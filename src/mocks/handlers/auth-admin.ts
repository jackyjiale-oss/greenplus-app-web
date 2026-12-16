import { delay, http, HttpResponse } from 'msw';

import type {
  AuditLogResponse,
  CreatedResponse,
  PermissionResponse,
  RoleListItemResponse,
  RoleResponse,
  UserListItemResponse,
  UserResponse,
  UserStatus,
} from '@/api/generated/model';
import type { Permission } from '@/config/permissions';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb, type MockSession } from '../db';
import type { MockAdminUser } from '../fixtures/admin-users';
import { AUTH_EVENT_TYPES } from '../fixtures/auth-audit';
import { ROLE_IDS, type MockRole } from '../fixtures/roles';
import { MOCK_USERS } from '../fixtures/users';
import { problem } from '../problem';
import { hasConfirmedMfa, requirePermission, requireSession } from '../session';

const nowIso = (): string => new Date().toISOString();
const noContent = (headers?: Record<string, string>): Response =>
  new HttpResponse(null, { status: 204, headers });
const param = (raw: unknown, name: string): string =>
  (raw as Record<string, string | undefined>)[name] ?? '';

// ---------- ETags (`"<kind>-<id>-<version>"`) ----------

const userEtag = (u: MockAdminUser): string => `"user-${u.id}-${String(u.version)}"`;
const roleEtag = (r: MockRole): string => `"role-${r.id}-${String(r.version)}"`;

/** The 412 for an `If-Match` that does not name the current version (`*` matches; no header: no check). */
function preconditionFailed(request: Request, etag: string): Response | null {
  const ifMatch = request.headers.get('if-match');
  return ifMatch && ifMatch !== '*' && ifMatch !== etag
    ? problem(412, 'concurrency.precondition_failed', 'The data changed since you loaded it.')
    : null;
}

// ---------- request helpers ----------

/** The session when it holds `permission`, otherwise the 401 or 403 to answer with. */
function authorize(request: Request, permission: Permission): MockSession | Response {
  const session = requireSession(request);
  if (session instanceof Response) return session;
  return requirePermission(session, permission) ?? session;
}

async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const parsed: unknown = await request.json().catch(() => null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const requiredMessage = (field: string): string => `The '${field}' field is required.`;

const validationFailed = (errors: Record<string, string[]>): Response =>
  problem(400, 'validation.failed', 'One or more validation errors occurred.', { errors });

/** Collects the first problem of each field so one answer lists them all, as the API's validators do. */
class Errors {
  readonly errors: Record<string, string[]> = {};
  add(field: string, message: string): void {
    this.errors[field] ??= [message];
  }
  require(field: string, value: string): void {
    if (!value) this.add(field, requiredMessage(field));
  }
  get response(): Response | null {
    return Object.keys(this.errors).length > 0 ? validationFailed(this.errors) : null;
  }
}

const invalidSort = (sort: string): Response =>
  problem(400, 'pagination.invalid_sort', `The sort '${sort}' is not supported.`);

const slugOf = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** The distinct string ids a body field holds, or null when it is not an array of non-empty strings. */
function idsOf(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value.map((v) => (typeof v === 'string' ? v : ''));
  return ids.some((id) => !id) ? null : [...new Set(ids)];
}

// ---------- lookups and rules ----------

const userNotFound = (id: string): Response =>
  problem(404, 'auth.user_not_found', `User '${id}' was not found.`, { params: { id } });
const roleNotFound = (id: string): Response =>
  problem(404, 'auth.role_not_found', `Role '${id}' was not found.`, { params: { id } });

const findUser = (id: string): MockAdminUser | undefined =>
  mockDb.adminUsers.find((u) => u.id === id);
const findRole = (id: string): MockRole | undefined => mockDb.roles.find((r) => r.id === id);

const permissionCode = (id: string): string | undefined =>
  mockDb.permissions.find((p) => p.id === id)?.code;

/** The caller's permissions as the fixtures define them (the mock's session never follows the roles created here). */
const callerPermissions = (session: MockSession): readonly string[] =>
  MOCK_USERS.find((u) => u.id === session.userId)?.permissions ?? [];

const callerIsSuperAdmin = (session: MockSession): boolean =>
  MOCK_USERS.find((u) => u.id === session.userId)?.roles.includes('SuperAdmin') ?? false;

const isSuperAdmin = (user: MockAdminUser): boolean => user.roleIds.includes(ROLE_IDS.superAdmin);

/** The permission codes a role grants, deprecated ones left out (they never block a grant). */
function grantedCodes(role: MockRole): string[] {
  return role.permissionIds
    .map((id) => mockDb.permissions.find((p) => p.id === id))
    .filter((p): p is PermissionResponse => !!p && !p.isDeprecated)
    .map((p) => p.code);
}

/** Whether an active SuperAdmin other than `user` exists. */
const anotherActiveSuperAdmin = (user: MockAdminUser): boolean =>
  mockDb.adminUsers.some((u) => u.id !== user.id && u.status === 'Active' && isSuperAdmin(u));

const manageSuperAdminDenied = (): Response =>
  problem(
    403,
    'auth.cannot_manage_super_admin',
    'Only an active SuperAdmin may manage a SuperAdmin account.',
  );

const permissionGrantDenied = (): Response =>
  problem(
    403,
    'auth.permission_grant_not_allowed',
    'You cannot grant a permission you do not hold yourself.',
  );

const lastSuperAdmin = (): Response =>
  problem(409, 'auth.last_super_admin', 'The last active SuperAdmin cannot be demoted or locked.');

/**
 * The 403 for adding roles to a user: SuperAdmin needs a SuperAdmin caller, and a role may grant only what
 * the caller holds. Roles in `held` are not checked. Null when it is allowed.
 */
function checkRoleGrants(session: MockSession, roleIds: string[], held: string[]): Response | null {
  const added = roleIds.filter((id) => !held.includes(id));
  if (added.includes(ROLE_IDS.superAdmin) && !callerIsSuperAdmin(session)) {
    return manageSuperAdminDenied();
  }
  const mine = callerPermissions(session);
  for (const id of added) {
    const role = findRole(id);
    if (role && grantedCodes(role).some((code) => !mine.includes(code))) {
      return permissionGrantDenied();
    }
  }
  return null;
}

// ---------- views ----------

const toUserListItem = (u: MockAdminUser): UserListItemResponse => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  status: u.status,
  emailConfirmed: u.emailConfirmed,
  isLockedOut: u.isLockedOut,
  createdAt: u.createdAt,
  lastLoginAt: u.lastLoginAt,
});

const toUserResponse = (u: MockAdminUser): UserResponse => ({
  id: u.id,
  email: u.email,
  emailConfirmed: u.emailConfirmed,
  displayName: u.displayName,
  locale: u.locale,
  timeZone: u.timeZone,
  status: u.status,
  hasPassword: u.hasPassword,
  isLockedOut: u.isLockedOut,
  lockoutEnd: u.lockoutEnd,
  lastLoginAt: u.lastLoginAt,
  passwordChangedAt: u.passwordChangedAt,
  createdAt: u.createdAt,
  mfaEnabled: hasConfirmedMfa(u.id),
  roles: u.roleIds.flatMap((id) => {
    const role = findRole(id);
    return role ? [{ id: role.id, name: role.name }] : [];
  }),
});

const toRoleListItem = (r: MockRole): RoleListItemResponse => ({
  id: r.id,
  name: r.name,
  description: r.description,
  isSystem: r.isSystem,
  permissionCount: r.permissionIds.length,
  createdAt: r.createdAt,
});

const toRoleResponse = (r: MockRole): RoleResponse => ({
  id: r.id,
  name: r.name,
  description: r.description,
  isSystem: r.isSystem,
  createdAt: r.createdAt,
  permissions: r.permissionIds
    .flatMap((id) => {
      const permission = mockDb.permissions.find((p) => p.id === id);
      return permission
        ? [{ id: permission.id, code: permission.code, isDeprecated: permission.isDeprecated }]
        : [];
    })
    .sort((a, b) => a.code.localeCompare(b.code)),
});

function created(path: string, id: string): Response {
  return HttpResponse.json({ id } satisfies CreatedResponse, {
    status: 201,
    headers: { Location: `/api/v1${path}/${id}` },
  });
}

/** Ends every active session of a user, as locking, forced resets and revocation do. */
function endSessions(userId: string): void {
  for (const session of mockDb.sessions) {
    if (session.userId === userId && session.status === 'active') session.status = 'revoked';
  }
}

// ---------- users ----------

const USER_SORTS = ['createdAt', '-createdAt', 'email', '-email'];
const STATUSES: readonly string[] = ['Active', 'Suspended'] satisfies UserStatus[];

function listUsers(request: Request): Response {
  const session = authorize(request, 'auth.user.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? '-createdAt';
  if (!USER_SORTS.includes(sort)) return invalidSort(sort);
  const errors = new Errors();
  const status = url.searchParams.get('status');
  if (status && !STATUSES.includes(status)) {
    errors.add('Status', "The 'Status' field is not a valid status.");
  }
  const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
  if (search.length > 256) errors.add('Search', "The 'Search' field is too long.");
  if (errors.response) return errors.response;
  const key = sort.replace('-', '') as 'createdAt' | 'email';
  const direction = sort.startsWith('-') ? -1 : 1;
  const users = mockDb.adminUsers
    .filter((u) => !status || u.status === status)
    .filter((u) => !search || u.email.toLowerCase().startsWith(search))
    .sort(
      (a, b) =>
        direction * a[key].toLowerCase().localeCompare(b[key].toLowerCase()) ||
        a.id.localeCompare(b.id),
    );
  return HttpResponse.json(cursorPage(users.map(toUserListItem), url));
}

async function createUser(request: Request): Promise<Response> {
  const session = authorize(request, 'auth.user.create');
  if (session instanceof Response) return session;
  const body = await bodyOf(request);
  const email = textOf(body.email);
  const displayName = textOf(body.displayName);
  const errors = new Errors();
  errors.require('Email', email);
  if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) {
    errors.add('Email', "The 'Email' field is not a valid e-mail address.");
  }
  if (email.length > 256) errors.add('Email', "The 'Email' field is too long.");
  errors.require('DisplayName', displayName);
  if (displayName.length > 200) errors.add('DisplayName', "The 'DisplayName' field is too long.");
  const given = body.roleIds == null ? [] : idsOf(body.roleIds);
  if (given === null) errors.add('RoleIds', "The 'RoleIds' field holds an empty id.");
  else if (given.length > 50) errors.add('RoleIds', "The 'RoleIds' field holds too many ids.");
  if (errors.response) return errors.response;

  const roleIds = given ?? [];
  if (mockDb.adminUsers.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return problem(409, 'auth.email_taken', `The email '${email}' is already in use.`, {
      params: { email },
    });
  }
  if (roleIds.length > 0) {
    if (!callerPermissions(session).includes('auth.user.assign_roles')) {
      return problem(
        403,
        'auth.role_assignment_not_allowed',
        'You may not assign roles when creating a user.',
      );
    }
    const missing = roleIds.find((id) => !findRole(id));
    if (missing) return roleNotFound(missing);
    const denied = checkRoleGrants(session, roleIds, []);
    if (denied) return denied;
  }
  const id = `user-${slugOf(email)}`;
  mockDb.adminUsers.push({
    id,
    email,
    emailConfirmed: false,
    displayName,
    locale: textOf(body.locale) || 'en',
    timeZone: 'Asia/Kuala_Lumpur',
    status: 'Active',
    hasPassword: false,
    isLockedOut: false,
    lockoutEnd: null,
    lastLoginAt: null,
    passwordChangedAt: null,
    createdAt: nowIso(),
    roleIds: roleIds.length > 0 ? roleIds : [ROLE_IDS.user],
    version: 1,
  });
  return created('/admin/auth/users', id);
}

interface UserActionOptions {
  /** A check made before the user is looked up (the self-protection rules). */
  beforeLookup?: (session: MockSession, id: string) => Response | null;
}

/** Runs an action on a user: permission, lookup, then the SuperAdmin protection every action shares. */
function onUser(
  request: Request,
  rawId: unknown,
  permission: Permission,
  run: (user: MockAdminUser) => Response | null,
  options: UserActionOptions = {},
): Response {
  const session = authorize(request, permission);
  if (session instanceof Response) return session;
  const id = param(rawId, 'id');
  const early = options.beforeLookup?.(session, id);
  if (early) return early;
  const user = findUser(id);
  if (!user) return userNotFound(id);
  if (isSuperAdmin(user) && !callerIsSuperAdmin(session)) return manageSuperAdminDenied();
  return run(user) ?? noContent();
}

const lockUser = (request: Request, id: unknown): Response =>
  onUser(
    request,
    id,
    'auth.user.lock',
    (user) => {
      if (isSuperAdmin(user) && user.status === 'Active' && !anotherActiveSuperAdmin(user)) {
        return lastSuperAdmin();
      }
      user.status = 'Suspended';
      endSessions(user.id);
      return null;
    },
    {
      beforeLookup: (session, target) =>
        session.userId === target
          ? problem(400, 'auth.cannot_lock_self', 'You cannot lock your own account.')
          : null,
    },
  );

const unlockUser = (request: Request, id: unknown): Response =>
  onUser(request, id, 'auth.user.lock', (user) => {
    user.status = 'Active';
    user.isLockedOut = false;
    user.lockoutEnd = null;
    return null;
  });

const forcePasswordReset = (request: Request, id: unknown): Response =>
  onUser(request, id, 'auth.user.reset_password', (user) => {
    if (user.status === 'Suspended') {
      return problem(403, 'auth.account_inactive', 'This account is suspended.');
    }
    endSessions(user.id);
    return new HttpResponse(null, { status: 202 });
  });

const revokeSessions = (request: Request, id: unknown): Response =>
  onUser(request, id, 'auth.user.revoke_sessions', (user) => {
    endSessions(user.id);
    return null;
  });

const resetMfa = (request: Request, id: unknown): Response =>
  onUser(
    request,
    id,
    'auth.user.reset_mfa',
    (user) => {
      const methods = mockDb.mfaMethods[user.id] ?? [];
      if (methods.length === 0) return null;
      if (methods.some((m) => m.confirmed)) endSessions(user.id);
      mockDb.mfaMethods[user.id] = [];
      return null;
    },
    {
      beforeLookup: (session, target) =>
        session.userId === target
          ? problem(
              400,
              'auth.cannot_reset_own_mfa',
              'Use your own security settings to reset your two-step verification.',
            )
          : null,
    },
  );

async function assignRoles(request: Request, rawId: unknown): Promise<Response> {
  const session = authorize(request, 'auth.user.assign_roles');
  if (session instanceof Response) return session;
  const id = param(rawId, 'id');
  const user = findUser(id);
  if (!user) return userNotFound(id);
  const roleIds = idsOf((await bodyOf(request)).roleIds);
  if (roleIds === null || roleIds.length > 50) {
    return validationFailed({ RoleIds: [requiredMessage('RoleIds')] });
  }
  const stale = preconditionFailed(request, userEtag(user));
  if (stale) return stale;
  if (isSuperAdmin(user) && !callerIsSuperAdmin(session)) return manageSuperAdminDenied();
  const missing = roleIds.find((roleId) => !findRole(roleId));
  if (missing) return roleNotFound(missing);
  const denied = checkRoleGrants(session, roleIds, user.roleIds);
  if (denied) return denied;
  const demoted = isSuperAdmin(user) && !roleIds.includes(ROLE_IDS.superAdmin);
  if (demoted && user.status === 'Active' && !anotherActiveSuperAdmin(user)) {
    return lastSuperAdmin();
  }
  user.roleIds = roleIds;
  user.version += 1;
  return noContent({ ETag: userEtag(user) });
}

// ---------- roles ----------

const ROLE_SORTS = ['name', '-name', 'createdAt', '-createdAt'];

function listRoles(request: Request): Response {
  const session = authorize(request, 'auth.role.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? 'name';
  if (!ROLE_SORTS.includes(sort)) return invalidSort(sort);
  const key = sort.replace('-', '') as 'name' | 'createdAt';
  const direction = sort.startsWith('-') ? -1 : 1;
  const roles = [...mockDb.roles].sort(
    (a, b) =>
      direction * a[key].toLowerCase().localeCompare(b[key].toLowerCase()) ||
      a.id.localeCompare(b.id),
  );
  return HttpResponse.json(cursorPage(roles.map(toRoleListItem), url));
}

function validateRole(
  body: Record<string, unknown>,
): { name: string; description: string } | Response {
  const name = textOf(body.name);
  const description = typeof body.description === 'string' ? body.description : null;
  const errors = new Errors();
  errors.require('Name', name);
  if (name.length > 100) errors.add('Name', "The 'Name' field must be at most 100 characters.");
  if (description === null) errors.add('Description', requiredMessage('Description'));
  else if (description.length > 500) {
    errors.add('Description', "The 'Description' field must be at most 500 characters.");
  }
  return errors.response ?? { name, description: description ?? '' };
}

const nameTaken = (name: string, exceptId?: string): Response | null =>
  mockDb.roles.some((r) => r.id !== exceptId && r.name.toLowerCase() === name.toLowerCase())
    ? problem(409, 'auth.role_name_taken', `The role name '${name}' is already in use.`, {
        params: { name },
      })
    : null;

const systemRoleProtected = (): Response =>
  problem(409, 'auth.system_role_protected', 'A system role cannot be changed.');

async function createRole(request: Request): Promise<Response> {
  const session = authorize(request, 'auth.role.manage');
  if (session instanceof Response) return session;
  const valid = validateRole(await bodyOf(request));
  if (valid instanceof Response) return valid;
  const taken = nameTaken(valid.name);
  if (taken) return taken;
  let id = `role-${slugOf(valid.name)}`;
  while (findRole(id)) id += '-2';
  mockDb.roles.push({
    id,
    name: valid.name,
    description: valid.description,
    isSystem: false,
    createdAt: nowIso(),
    permissionIds: [],
    version: 1,
  });
  return created('/admin/auth/roles', id);
}

async function updateRole(request: Request, rawId: unknown): Promise<Response> {
  const session = authorize(request, 'auth.role.manage');
  if (session instanceof Response) return session;
  const id = param(rawId, 'id');
  const role = findRole(id);
  if (!role) return roleNotFound(id);
  const stale = preconditionFailed(request, roleEtag(role));
  if (stale) return stale;
  const valid = validateRole(await bodyOf(request));
  if (valid instanceof Response) return valid;
  if (role.isSystem) return systemRoleProtected();
  const taken = nameTaken(valid.name, role.id);
  if (taken) return taken;
  role.name = valid.name;
  role.description = valid.description;
  role.version += 1;
  return noContent({ ETag: roleEtag(role) });
}

function deleteRole(request: Request, rawId: unknown): Response {
  const session = authorize(request, 'auth.role.manage');
  if (session instanceof Response) return session;
  const id = param(rawId, 'id');
  const role = findRole(id);
  if (!role) return roleNotFound(id);
  if (role.isSystem) return systemRoleProtected();
  mockDb.roles = mockDb.roles.filter((r) => r.id !== id);
  for (const user of mockDb.adminUsers) {
    if (user.roleIds.includes(id)) {
      user.roleIds = user.roleIds.filter((roleId) => roleId !== id);
      user.version += 1;
    }
  }
  return noContent();
}

async function setRolePermissions(request: Request, rawId: unknown): Promise<Response> {
  const session = authorize(request, 'auth.role.manage');
  if (session instanceof Response) return session;
  const id = param(rawId, 'id');
  const role = findRole(id);
  if (!role) return roleNotFound(id);
  const stale = preconditionFailed(request, roleEtag(role));
  if (stale) return stale;
  const permissionIds = idsOf((await bodyOf(request)).permissionIds);
  if (permissionIds === null || permissionIds.length > 500) {
    return validationFailed({ PermissionIds: [requiredMessage('PermissionIds')] });
  }
  for (const permissionId of permissionIds) {
    const permission = mockDb.permissions.find((p) => p.id === permissionId);
    if (!permission || (permission.isDeprecated && !role.permissionIds.includes(permissionId))) {
      return problem(
        400,
        'auth.permission_not_found',
        `Permission '${permissionId}' was not found.`,
        { params: { id: permissionId } },
      );
    }
  }
  const mine = callerPermissions(session);
  const added = permissionIds.filter((p) => !role.permissionIds.includes(p));
  if (added.some((p) => !mine.includes(permissionCode(p) ?? ''))) return permissionGrantDenied();
  if (role.id === ROLE_IDS.superAdmin) return systemRoleProtected();
  const unchanged =
    added.length === 0 && role.permissionIds.every((p) => permissionIds.includes(p));
  if (!unchanged) {
    role.permissionIds = permissionIds;
    role.version += 1;
  }
  return noContent({ ETag: roleEtag(role) });
}

// ---------- permissions ----------

function listPermissions(request: Request): Response {
  const session = authorize(request, 'auth.permission.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? 'code';
  if (sort !== 'code') return invalidSort(sort);
  const includeDeprecated = url.searchParams.get('includeDeprecated') === 'true';
  const permissions = mockDb.permissions
    .filter((p) => includeDeprecated || !p.isDeprecated)
    .sort((a, b) => a.code.localeCompare(b.code));
  return HttpResponse.json(cursorPage(permissions, url));
}

// ---------- sign-in log ----------

const INSTANT = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/** An ISO 8601 date or date-time as an instant (no offset means UTC; a date alone is midnight), or null. */
function parseInstant(value: string): number | null {
  if (!INSTANT.test(value)) return null;
  const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
  const ms = Date.parse(value.includes('T') && !hasOffset ? `${value}Z` : value);
  return Number.isNaN(ms) ? null : ms;
}

function listAuditLogs(request: Request): Response {
  const session = authorize(request, 'auth.audit.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? '-occurredAt';
  if (sort !== '-occurredAt' && sort !== 'occurredAt') return invalidSort(sort);
  const succeededText = url.searchParams.get('succeeded');
  if (succeededText && succeededText !== 'true' && succeededText !== 'false') {
    return problem(400, 'request.malformed', "The 'succeeded' value is not a boolean.");
  }
  const errors = new Errors();
  const eventType = (url.searchParams.get('eventType') ?? '').trim();
  if (eventType && !AUTH_EVENT_TYPES.includes(eventType)) {
    errors.add('EventType', `'${eventType}' is not a known event type.`);
  }
  const fromText = (url.searchParams.get('from') ?? '').trim();
  const toText = (url.searchParams.get('to') ?? '').trim();
  const from = fromText ? parseInstant(fromText) : null;
  const to = toText ? parseInstant(toText) : null;
  if (fromText && from === null) errors.add('From', "The 'From' field is not an ISO 8601 date.");
  if (toText && to === null) errors.add('To', "The 'To' field is not an ISO 8601 date.");
  if (from !== null && to !== null && to < from) {
    errors.add('To', "The 'To' field must not be earlier than 'From'.");
  }
  if (errors.response) return errors.response;

  const userId = (url.searchParams.get('userId') ?? '').trim();
  const direction = sort.startsWith('-') ? -1 : 1;
  const logs = mockDb.authAuditLogs
    .filter((l) => !userId || l.userId === userId)
    .filter((l) => !eventType || l.eventType === eventType)
    .filter((l) => !succeededText || l.succeeded === (succeededText === 'true'))
    .filter((l) => from === null || Date.parse(l.occurredAt) >= from)
    .filter((l) => to === null || Date.parse(l.occurredAt) <= to)
    .sort(
      (a, b) =>
        direction * (Date.parse(a.occurredAt) - Date.parse(b.occurredAt)) ||
        direction * (Number(a.id) - Number(b.id)),
    );
  return HttpResponse.json(cursorPage<AuditLogResponse>(logs, url));
}

// ---------- routes ----------

const USERS = '/admin/auth/users';
const ROLES = '/admin/auth/roles';

export const authAdminHandlers = [
  http.get(apiUrl(USERS), async ({ request }) => {
    await delay();
    return listUsers(request);
  }),
  http.post(apiUrl(USERS), async ({ request }) => {
    await delay();
    return createUser(request);
  }),
  http.get(apiUrl(`${USERS}/:id`), async ({ request, params }) => {
    await delay();
    const session = authorize(request, 'auth.user.view');
    if (session instanceof Response) return session;
    const user = findUser(param(params, 'id'));
    if (!user) return userNotFound(param(params, 'id'));
    return HttpResponse.json(toUserResponse(user), { headers: { ETag: userEtag(user) } });
  }),
  http.post(apiUrl(`${USERS}/:id/lock`), async ({ request, params }) => {
    await delay();
    return lockUser(request, params);
  }),
  http.post(apiUrl(`${USERS}/:id/unlock`), async ({ request, params }) => {
    await delay();
    return unlockUser(request, params);
  }),
  http.post(apiUrl(`${USERS}/:id/force-password-reset`), async ({ request, params }) => {
    await delay();
    return forcePasswordReset(request, params);
  }),
  http.post(apiUrl(`${USERS}/:id/revoke-sessions`), async ({ request, params }) => {
    await delay();
    return revokeSessions(request, params);
  }),
  http.post(apiUrl(`${USERS}/:id/reset-mfa`), async ({ request, params }) => {
    await delay();
    return resetMfa(request, params);
  }),
  http.put(apiUrl(`${USERS}/:id/roles`), async ({ request, params }) => {
    await delay();
    return assignRoles(request, params);
  }),

  http.get(apiUrl(ROLES), async ({ request }) => {
    await delay();
    return listRoles(request);
  }),
  http.post(apiUrl(ROLES), async ({ request }) => {
    await delay();
    return createRole(request);
  }),
  http.get(apiUrl(`${ROLES}/:id`), async ({ request, params }) => {
    await delay();
    const session = authorize(request, 'auth.role.view');
    if (session instanceof Response) return session;
    const role = findRole(param(params, 'id'));
    if (!role) return roleNotFound(param(params, 'id'));
    return HttpResponse.json(toRoleResponse(role), { headers: { ETag: roleEtag(role) } });
  }),
  http.put(apiUrl(`${ROLES}/:id`), async ({ request, params }) => {
    await delay();
    return updateRole(request, params);
  }),
  http.delete(apiUrl(`${ROLES}/:id`), async ({ request, params }) => {
    await delay();
    return deleteRole(request, params);
  }),
  http.put(apiUrl(`${ROLES}/:id/permissions`), async ({ request, params }) => {
    await delay();
    return setRolePermissions(request, params);
  }),

  http.get(apiUrl('/admin/auth/permissions'), async ({ request }) => {
    await delay();
    return listPermissions(request);
  }),
  http.get(apiUrl('/admin/auth/audit-logs'), async ({ request }) => {
    await delay();
    return listAuditLogs(request);
  }),
];
