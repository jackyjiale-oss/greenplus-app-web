import { delay, http, HttpResponse } from 'msw';

import type {
  AppItem,
  CompanyAppResponse,
  CompanyDeviceListItemResponse,
  CompanyMemberListItemResponse,
  CompanyMemberResponse,
  CompanyStatus,
  CreatedResponse,
  DeviceStatus,
  MemberType,
} from '@/api/generated/model';
import type { Permission } from '@/config/permissions';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb, type MockSession } from '../db';
import type {
  MockCompanyApp,
  MockCompanyDevice,
  MockCompanyMember,
} from '../fixtures/company-admin';
import { MOCK_USERS } from '../fixtures/users';
import { problem } from '../problem';
import { requireSession } from '../session';

const DEVICE_LIMIT = 200;
const NO_CONTENT = (): Response => new HttpResponse(null, { status: 204 });

const hasPermission = (session: MockSession, permission: Permission): boolean =>
  MOCK_USERS.find((u) => u.id === session.userId)?.permissions.includes(permission) ?? false;

/**
 * The API's access rule: an active CompanyAdmin of an existing company, or the global permission
 * (`cloudverify.company.view` to read, `cloudverify.member.manage` to write). Otherwise 403.
 */
export function requireCompanyActor(
  session: MockSession,
  companyId: string,
  write: boolean,
): Response | null {
  // A disabled company locks its own admins out, as the API does; a permission holder still gets in.
  const exists = mockDb.companies.some((c) => c.id === companyId && c.status === 'Active');
  const isAdmin =
    exists &&
    mockDb.companyMembers.some(
      (m) =>
        m.companyId === companyId &&
        m.userId === session.userId &&
        m.memberType === 'CompanyAdmin' &&
        m.status === 'Active',
    );
  const permitted = hasPermission(
    session,
    write ? 'cloudverify.member.manage' : 'cloudverify.company.view',
  );
  if (isAdmin || permitted) return null;
  return problem(
    403,
    'cloudverify.not_company_admin',
    'You are not an administrator of this company.',
  );
}

interface Ctx {
  session: MockSession;
  companyId: string;
}

/** The session and company id, or the 401/403 to answer with. */
function authorize(request: Request, companyId: string, write: boolean): Ctx | Response {
  const session = requireSession(request);
  if (session instanceof Response) return session;
  const refused = requireCompanyActor(session, companyId, write);
  if (refused) return refused;
  // Only a permission holder gets this far for a company that does not exist.
  if (!mockDb.companies.some((c) => c.id === companyId)) {
    return notFound('cloudverify.company_not_found', 'Company not found.');
  }
  return { session, companyId };
}

const validationFailed = (field: string, message: string): Response =>
  problem(400, 'validation.failed', 'One or more validation errors occurred.', {
    errors: { [field]: [message] },
  });

const nowIso = (): string => new Date().toISOString();

const seatsUsed = (appId: string): number =>
  mockDb.memberGrants.filter((g) => g.companyAppId === appId).length;

const toAppResponse = (app: MockCompanyApp): CompanyAppResponse => ({
  id: app.id,
  appId: app.appId,
  appCode: app.appCode,
  appName: app.appName,
  databaseId: app.databaseId,
  databaseCode: app.databaseCode,
  startDate: app.startDate,
  expiryDate: app.expiryDate,
  maxUsers: app.maxUsers,
  seatsUsed: seatsUsed(app.id),
  status: app.status,
  statusReason: app.statusReason,
  modules: app.modules,
});

const findMember = (companyId: string, memberId: string): MockCompanyMember | undefined =>
  mockDb.companyMembers.find((m) => m.companyId === companyId && m.id === memberId);

const notFound = (code: string, detail: string): Response => problem(404, code, detail);

function toMemberResponse(member: MockCompanyMember): CompanyMemberResponse {
  const apps: AppItem[] = mockDb.memberGrants
    .filter((g) => g.memberId === member.id)
    .flatMap((grant) => {
      const app = mockDb.companyApps.find((a) => a.id === grant.companyAppId);
      if (!app) return [];
      return [
        {
          companyAppId: app.id,
          appCode: app.appCode,
          expiryDate: grant.expiryDate,
          grantedAt: grant.grantedAt,
          grantedBy: grant.grantedBy,
          modules: app.modules.filter((m) => grant.moduleIds.includes(m.id)),
        },
      ];
    });
  return {
    id: member.id,
    userId: member.userId,
    email: member.email,
    displayName: member.displayName,
    memberType: member.memberType,
    employeeCode: member.employeeCode,
    status: member.status,
    statusChangedAt: member.statusChangedAt,
    statusReason: member.statusReason,
    createdAt: member.createdAt,
    apps,
  };
}

const toListItem = (member: MockCompanyMember): CompanyMemberListItemResponse => ({
  id: member.id,
  userId: member.userId,
  email: member.email,
  displayName: member.displayName,
  memberType: member.memberType,
  status: member.status,
  employeeCode: member.employeeCode,
  createdAt: member.createdAt,
});

const toDeviceResponse = (device: MockCompanyDevice): CompanyDeviceListItemResponse => ({
  id: device.id,
  memberId: device.memberId,
  userId: device.userId,
  email: device.email,
  displayName: device.displayName,
  deviceId: device.deviceId,
  platform: device.platform,
  model: device.model,
  deviceName: device.deviceName,
  status: device.status,
  requestedAt: device.requestedAt,
  lastSeenAt: device.lastSeenAt,
});

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

async function reasonOf(request: Request): Promise<string | Response> {
  const body = (await request.json().catch(() => null)) as { reason?: unknown } | null;
  const reason = textOf(body?.reason);
  return reason || validationFailed('Reason', "The 'Reason' field is required.");
}

interface MemberParams {
  companyId: string;
  memberId: string;
  companyAppId: string;
  deviceId: string;
}
const params = (raw: unknown): MemberParams => raw as MemberParams;

/** Disable/enable guards shared by both: a CompanyAdmin target needs a platform admin. */
function guardAdminTarget(session: MockSession, target: MockCompanyMember): Response | null {
  if (
    target.memberType === 'CompanyAdmin' &&
    !hasPermission(session, 'cloudverify.member.manage')
  ) {
    return problem(
      403,
      'cloudverify.company_admin_requires_admin',
      'Only a platform administrator may manage a company administrator.',
    );
  }
  return null;
}

export const companyAdminHandlers = [
  http.get(apiUrl('/cloud-verify/companies/:companyId/apps'), async ({ request, params: raw }) => {
    await delay();
    const ctx = authorize(request, params(raw).companyId, false);
    if (ctx instanceof Response) return ctx;
    const apps = mockDb.companyApps.filter((a) => a.companyId === ctx.companyId);
    return HttpResponse.json(apps.map(toAppResponse));
  }),

  http.get(
    apiUrl('/cloud-verify/companies/:companyId/members'),
    async ({ request, params: raw }) => {
      await delay();
      const ctx = authorize(request, params(raw).companyId, false);
      if (ctx instanceof Response) return ctx;
      const url = new URL(request.url);
      const memberType = url.searchParams.get('memberType') as MemberType | null;
      const status = url.searchParams.get('status') as CompanyStatus | null;
      const sort = url.searchParams.get('sort');
      const members = mockDb.companyMembers
        .filter((m) => m.companyId === ctx.companyId)
        .filter((m) => !memberType || m.memberType === memberType)
        .filter((m) => !status || m.status === status)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) * (sort === '-createdAt' ? -1 : 1));
      return HttpResponse.json(cursorPage(members.map(toListItem), url));
    },
  ),

  http.post(
    apiUrl('/cloud-verify/companies/:companyId/members'),
    async ({ request, params: raw }) => {
      await delay();
      const ctx = authorize(request, params(raw).companyId, true);
      if (ctx instanceof Response) return ctx;
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      const email = textOf(body?.email);
      if (!email.includes('@'))
        return validationFailed('Email', "The 'Email' field is not a valid e-mail address.");
      const displayName = textOf(body?.displayName);
      if (!displayName)
        return validationFailed('DisplayName', "The 'DisplayName' field is required.");
      if (body?.memberType !== 'AppUser' && body?.memberType !== 'CompanyAdmin') {
        return validationFailed('MemberType', "The 'MemberType' field is required.");
      }
      if (
        body.memberType === 'CompanyAdmin' &&
        !hasPermission(ctx.session, 'cloudverify.member.manage')
      ) {
        return problem(
          403,
          'cloudverify.company_admin_requires_admin',
          'Only a platform administrator may add a company administrator.',
        );
      }
      const exists = mockDb.companyMembers.some(
        (m) => m.companyId === ctx.companyId && m.email.toLowerCase() === email.toLowerCase(),
      );
      if (exists)
        return problem(409, 'cloudverify.already_member', 'This person is already a member.');

      const slug = email.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const id = `member-${ctx.companyId.replace('company-', '')}-${slug}`;
      mockDb.companyMembers.push({
        id,
        companyId: ctx.companyId,
        userId: `user-${slug}`,
        email,
        displayName,
        memberType: body.memberType,
        employeeCode: textOf(body.employeeCode) || null,
        status: 'Active',
        statusChangedAt: null,
        statusReason: null,
        createdAt: nowIso(),
      });
      const created: CreatedResponse = { id };
      return HttpResponse.json(created, { status: 201 });
    },
  ),

  http.get(
    apiUrl('/cloud-verify/companies/:companyId/members/:memberId'),
    async ({ request, params: raw }) => {
      await delay();
      const ctx = authorize(request, params(raw).companyId, false);
      if (ctx instanceof Response) return ctx;
      const member = findMember(ctx.companyId, params(raw).memberId);
      if (!member) return notFound('cloudverify.member_not_found', 'Member not found.');
      return HttpResponse.json(toMemberResponse(member));
    },
  ),

  http.post(
    apiUrl('/cloud-verify/companies/:companyId/members/:memberId/disable'),
    async ({ request, params: raw }) => {
      await delay();
      const ctx = authorize(request, params(raw).companyId, true);
      if (ctx instanceof Response) return ctx;
      const member = findMember(ctx.companyId, params(raw).memberId);
      if (!member) return notFound('cloudverify.member_not_found', 'Member not found.');
      if (member.userId === ctx.session.userId) {
        return problem(409, 'cloudverify.cannot_disable_self', 'You cannot disable yourself.');
      }
      const guard = guardAdminTarget(ctx.session, member);
      if (guard) return guard;
      const reason = await reasonOf(request);
      if (reason instanceof Response) return reason;
      member.status = 'Disabled';
      member.statusReason = reason;
      member.statusChangedAt = nowIso();
      return NO_CONTENT();
    },
  ),

  http.post(
    apiUrl('/cloud-verify/companies/:companyId/members/:memberId/enable'),
    async ({ request, params: raw }) => {
      await delay();
      const ctx = authorize(request, params(raw).companyId, true);
      if (ctx instanceof Response) return ctx;
      const member = findMember(ctx.companyId, params(raw).memberId);
      if (!member) return notFound('cloudverify.member_not_found', 'Member not found.');
      const guard = guardAdminTarget(ctx.session, member);
      if (guard) return guard;
      member.status = 'Active';
      member.statusReason = null;
      member.statusChangedAt = nowIso();
      return NO_CONTENT();
    },
  ),

  http.post(
    apiUrl('/cloud-verify/companies/:companyId/members/:memberId/apps/:companyAppId/grant'),
    async ({ request, params: raw }) => {
      await delay();
      const { memberId, companyAppId } = params(raw);
      const ctx = authorize(request, params(raw).companyId, true);
      if (ctx instanceof Response) return ctx;
      const member = findMember(ctx.companyId, memberId);
      if (!member) return notFound('cloudverify.member_not_found', 'Member not found.');
      const app = mockDb.companyApps.find(
        (a) => a.companyId === ctx.companyId && a.id === companyAppId,
      );
      if (!app) return notFound('cloudverify.subscription_not_found', 'Subscription not found.');

      const body = (await request.json().catch(() => null)) as {
        moduleIds?: unknown;
        expiryDate?: unknown;
      } | null;
      if (!Array.isArray(body?.moduleIds)) {
        return validationFailed('ModuleIds', "The 'ModuleIds' field is required.");
      }
      const moduleIds = body.moduleIds.filter((id): id is string => typeof id === 'string');
      const expiry = body.expiryDate;
      if (
        expiry !== null &&
        expiry !== undefined &&
        !(
          typeof expiry === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(expiry) &&
          !Number.isNaN(Date.parse(expiry))
        )
      ) {
        return validationFailed(
          'ExpiryDate',
          "The 'ExpiryDate' field must be a date (yyyy-mm-dd).",
        );
      }
      // An inactive module counts as subscribed: the UI hides it and the API decides.
      if (moduleIds.some((id) => !app.modules.some((m) => m.id === id))) {
        return problem(
          400,
          'cloudverify.module_not_subscribed',
          'A module is not part of the company subscription.',
        );
      }
      const existing = mockDb.memberGrants.find(
        (g) => g.memberId === member.id && g.companyAppId === app.id,
      );
      if (!existing && app.maxUsers !== null && seatsUsed(app.id) >= Number(app.maxUsers)) {
        return problem(409, 'cloudverify.seat_limit_reached', 'No seats are left for this app.');
      }
      const next = {
        memberId: member.id,
        companyAppId: app.id,
        moduleIds,
        expiryDate: textOf(body.expiryDate) || null,
        grantedAt: nowIso(),
        grantedBy: ctx.session.userId,
      };
      if (existing) Object.assign(existing, next);
      else mockDb.memberGrants.push(next);
      return NO_CONTENT();
    },
  ),

  http.delete(
    apiUrl('/cloud-verify/companies/:companyId/members/:memberId/apps/:companyAppId'),
    async ({ request, params: raw }) => {
      await delay();
      const { memberId, companyAppId } = params(raw);
      const ctx = authorize(request, params(raw).companyId, true);
      if (ctx instanceof Response) return ctx;
      const member = findMember(ctx.companyId, memberId);
      if (!member) return notFound('cloudverify.member_not_found', 'Member not found.');
      const index = mockDb.memberGrants.findIndex(
        (g) => g.memberId === member.id && g.companyAppId === companyAppId,
      );
      if (index < 0)
        return notFound('cloudverify.access_not_found', 'This member has no such access.');
      mockDb.memberGrants.splice(index, 1);
      return NO_CONTENT();
    },
  ),

  http.get(
    apiUrl('/cloud-verify/companies/:companyId/devices'),
    async ({ request, params: raw }) => {
      await delay();
      const ctx = authorize(request, params(raw).companyId, false);
      if (ctx instanceof Response) return ctx;
      const status = new URL(request.url).searchParams.get('status') as DeviceStatus | null;
      const devices = mockDb.companyDevices
        .filter((d) => d.companyId === ctx.companyId)
        .filter((d) => !status || d.status === status)
        .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
        .slice(0, DEVICE_LIMIT);
      return HttpResponse.json(devices.map(toDeviceResponse));
    },
  ),

  ...(['approve', 'reject', 'disable', 'enable'] as const).map((action) =>
    http.post(
      apiUrl(`/cloud-verify/companies/:companyId/members/:memberId/devices/:deviceId/${action}`),
      async ({ request, params: raw }) => {
        await delay();
        const { memberId, deviceId } = params(raw);
        const ctx = authorize(request, params(raw).companyId, true);
        if (ctx instanceof Response) return ctx;
        const member = findMember(ctx.companyId, memberId);
        if (!member) return notFound('cloudverify.member_not_found', 'Member not found.');
        const device = mockDb.companyDevices.find(
          (d) => d.companyId === ctx.companyId && d.memberId === member.id && d.id === deviceId,
        );
        if (!device) return notFound('cloudverify.device_not_found', 'Device not found.');

        let reason: string | null = null;
        if (action === 'reject' || action === 'disable') {
          const given = await reasonOf(request);
          if (given instanceof Response) return given;
          reason = given;
        }
        if (action === 'reject' && device.status !== 'Pending') {
          return problem(
            409,
            'cloudverify.device_not_pending',
            'Only a pending device can be rejected.',
          );
        }
        device.status = {
          approve: 'Approved',
          enable: 'Approved',
          reject: 'Rejected',
          disable: 'Disabled',
        }[action] as DeviceStatus;
        device.statusReason = reason;
        return NO_CONTENT();
      },
    ),
  ),
];
