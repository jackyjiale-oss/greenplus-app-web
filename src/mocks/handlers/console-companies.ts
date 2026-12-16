import { delay, http, HttpResponse } from 'msw';

import type {
  AppResponse,
  AppRoutesResponse,
  CompanyDatabaseResponse,
  CompanyListItemResponse,
  CompanyResponse,
  CompanyStatus,
  CreatedResponse,
  ModuleItem,
  RouteItem,
} from '@/api/generated/model';
import type { Permission } from '@/config/permissions';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb, type MockSession } from '../db';
import type { MockApp, MockModule } from '../fixtures/catalogue';
import type { MockCompany } from '../fixtures/companies';
import type { MockCompanyApp } from '../fixtures/company-admin';
import type { MockDatabase } from '../fixtures/console-companies';
import { problem } from '../problem';
import { requirePermission, requireSession } from '../session';
import { toCompanyAppResponse } from '../subscriptions';

const RESERVED_APP_CODES = ['portal'];
const PREFIX = 'cloudverify.';

const nowIso = (): string => new Date().toISOString();
const noContent = (etag?: string): Response =>
  new HttpResponse(null, { status: 204, headers: etag ? { ETag: etag } : undefined });
const created = (id: string): Response =>
  HttpResponse.json({ id } satisfies CreatedResponse, { status: 201 });

const params = (raw: unknown): Record<string, string> => raw as Record<string, string>;
const param = (raw: unknown, name: string): string => params(raw)[name] ?? '';

// ---------- ETags (`"<kind>-<id>-<version>"`) ----------

const companyEtag = (c: MockCompany): string => `"company-${c.id}-${String(c.version)}"`;
const databaseEtag = (d: MockDatabase): string => `"database-${d.id}-${String(d.version)}"`;
const appEtag = (a: MockApp): string => `"app-${a.id}-${String(a.version)}"`;
const moduleEtag = (m: MockModule): string => `"module-${m.id}-${String(m.version)}"`;
const routesEtag = (appId: string): string =>
  `"routes-${appId}-${String(mockDb.appRoutes[appId]?.version ?? 1)}"`;
const subscriptionEtag = (s: MockCompanyApp): string =>
  `"subscription-${s.id}-${String(s.version)}"`;

/** The 412 for an `If-Match` that no longer names the current version (no header: no check). */
function preconditionFailed(request: Request, etag: string): Response | null {
  const ifMatch = request.headers.get('if-match');
  return ifMatch && ifMatch !== etag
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
const optionalText = (value: unknown): string | null => textOf(value) || null;

const validationFailed = (errors: Record<string, string[]>): Response =>
  problem(400, 'validation.failed', 'One or more validation errors occurred.', { errors });

const requiredMessage = (field: string): string => `The '${field}' field is required.`;
const required = (field: string): Record<string, string[]> => ({
  [field]: [requiredMessage(field)],
});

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

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(value));

/** An integer given as a number or a numeric string (the API accepts both), or null when it is not one. */
function intOf(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) ? n : null;
}

/**
 * Replays the first answer of an `Idempotency-Key` on this route: the same key and body returns it without
 * creating anything; the same key with another body is 422 `idempotency.key_reused`. Only successes are kept.
 */
async function idempotent(
  request: Request,
  scope: string,
  run: (body: Record<string, unknown>) => Response | Promise<Response>,
): Promise<Response> {
  const requestBody = await request.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(requestBody);
  } catch {
    parsed = null;
  }
  const body =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  const key = request.headers.get('idempotency-key');
  if (!key) return run(body);

  const slot = `${scope}|${key}`;
  const first = mockDb.idempotency[slot];
  if (first) {
    if (first.requestBody !== requestBody) {
      return problem(422, 'idempotency.key_reused', 'This key was used with a different request.');
    }
    return new HttpResponse(first.responseBody, {
      status: first.status,
      headers: { 'content-type': 'application/json' },
    });
  }
  const response = await run(body);
  if (response.ok) {
    mockDb.idempotency[slot] = {
      requestBody,
      status: response.status,
      responseBody: await response.clone().text(),
    };
  }
  return response;
}

// ---------- views ----------

const toDatabaseResponse = (d: MockDatabase): CompanyDatabaseResponse => ({
  id: d.id,
  code: d.code,
  databaseName: d.databaseName,
  label: d.label,
  isActive: d.isActive,
});

const toCompanyResponse = (c: MockCompany): CompanyResponse => ({
  id: c.id,
  code: c.code,
  name: c.name,
  registrationNumber: c.registrationNumber,
  email: c.email,
  phoneNumber: c.phoneNumber,
  address: c.address,
  status: c.status,
  statusChangedAt: c.statusChangedAt,
  statusChangedBy: c.statusChangedBy,
  statusReason: c.statusReason,
  createdAt: c.createdAt,
  server: c.server ? { ...c.server } : null,
  databases: mockDb.companyDatabases.filter((d) => d.companyId === c.id).map(toDatabaseResponse),
});

const toListItem = (c: MockCompany): CompanyListItemResponse => ({
  id: c.id,
  code: c.code,
  name: c.name,
  status: c.status,
  createdAt: c.createdAt,
});

const bySortOrder = (a: { sortOrder: number | string; id: string }, b: typeof a): number =>
  Number(a.sortOrder) - Number(b.sortOrder) || a.id.localeCompare(b.id);

const toModuleItem = ({ id, code, name, sortOrder, isActive }: MockModule): ModuleItem => ({
  id,
  code,
  name,
  sortOrder,
  isActive,
});

const toAppResponse = (a: MockApp): AppResponse => ({
  id: a.id,
  code: a.code,
  name: a.name,
  description: a.description,
  sortOrder: a.sortOrder,
  isActive: a.isActive,
  minAppVersion: a.minAppVersion,
  latestAppVersion: a.latestAppVersion,
  modules: [...a.modules].sort(bySortOrder).map(toModuleItem),
});

// ---------- lookups (each answers the API's 404) ----------

const companyNotFound = (id: string): Response =>
  problem(404, `${PREFIX}company_not_found`, `Company '${id}' was not found.`, { params: { id } });
const appNotFound = (id: string): Response =>
  problem(404, `${PREFIX}app_not_found`, `App '${id}' was not found.`, { params: { id } });
const moduleNotFound = (id: string): Response =>
  problem(404, `${PREFIX}app_module_not_found`, `Module '${id}' was not found in this app.`, {
    params: { id },
  });
const databaseNotFound = (id: string): Response =>
  problem(404, `${PREFIX}database_not_found`, `Database '${id}' was not found in this company.`, {
    params: { id },
  });
const subscriptionNotFound = (id: string): Response =>
  problem(
    404,
    `${PREFIX}subscription_not_found`,
    `App subscription '${id}' was not found in this company.`,
    { params: { id } },
  );

const findCompany = (id: string): MockCompany | undefined =>
  mockDb.companies.find((c) => c.id === id);
const findApp = (id: string): MockApp | undefined => mockDb.catalogueApps.find((a) => a.id === id);
const findDatabase = (companyId: string, id: string): MockDatabase | undefined =>
  mockDb.companyDatabases.find((d) => d.companyId === companyId && d.id === id);
const findSubscription = (companyId: string, id: string): MockCompanyApp | undefined =>
  mockDb.companyApps.find((s) => s.companyId === companyId && s.id === id);

async function reasonOf(request: Request): Promise<string | Response> {
  const reason = textOf((await bodyOf(request)).reason);
  return reason || validationFailed(required('Reason'));
}

const slugOf = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// ---------- companies ----------

const SORTS = ['name', '-name', 'createdAt', '-createdAt'];

function listCompanies(request: Request): Response {
  const session = authorize(request, 'cloudverify.company.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? 'name';
  if (!SORTS.includes(sort)) {
    return problem(400, 'pagination.invalid_sort', `The sort '${sort}' is not supported.`);
  }
  const status = url.searchParams.get('status');
  const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
  const key = sort.replace('-', '') as 'name' | 'createdAt';
  const direction = sort.startsWith('-') ? -1 : 1;
  const companies = mockDb.companies
    .filter((c) => !status || c.status === (status as CompanyStatus))
    .filter(
      (c) =>
        !search || c.code.toLowerCase().includes(search) || c.name.toLowerCase().includes(search),
    )
    .sort((a, b) => direction * a[key].localeCompare(b[key]) || a.id.localeCompare(b.id));
  return HttpResponse.json(cursorPage(companies.map(toListItem), url));
}

function companyDetails(body: Record<string, unknown>) {
  return {
    registrationNumber: optionalText(body.registrationNumber),
    email: optionalText(body.email),
    phoneNumber: optionalText(body.phoneNumber),
    address: optionalText(body.address),
  };
}

function validateCompany(body: Record<string, unknown>, withCode: boolean): Response | null {
  const errors = new Errors();
  if (withCode) errors.require('Code', textOf(body.code));
  errors.require('Name', textOf(body.name));
  const email = textOf(body.email);
  if (email && !email.includes('@')) {
    errors.add('Email', "The 'Email' field is not a valid e-mail address.");
  }
  return errors.response;
}

const companyHandlers = [
  http.get(apiUrl('/admin/cloud-verify/companies'), async ({ request }) => {
    await delay();
    return listCompanies(request);
  }),

  http.post(apiUrl('/admin/cloud-verify/companies'), async ({ request }) => {
    await delay();
    const session = authorize(request, 'cloudverify.company.manage');
    if (session instanceof Response) return session;
    return idempotent(request, 'companies', (body) => {
      const invalid = validateCompany(body, true);
      if (invalid) return invalid;
      const code = textOf(body.code).toUpperCase();
      if (mockDb.companies.some((c) => c.code === code)) {
        return problem(
          409,
          `${PREFIX}company_code_taken`,
          `The company code '${code}' is already in use.`,
          { params: { code } },
        );
      }
      const id = `company-${slugOf(code)}`;
      mockDb.companies.push({
        id,
        code,
        name: textOf(body.name),
        ...companyDetails(body),
        status: 'Active',
        statusChangedAt: null,
        statusChangedBy: null,
        statusReason: null,
        createdAt: nowIso(),
        server: null,
        version: 1,
      });
      return created(id);
    });
  }),

  http.get(apiUrl('/admin/cloud-verify/companies/:id'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.company.view');
    if (session instanceof Response) return session;
    const company = findCompany(param(raw, 'id'));
    if (!company) return companyNotFound(param(raw, 'id'));
    return HttpResponse.json(toCompanyResponse(company), {
      headers: { ETag: companyEtag(company) },
    });
  }),

  http.put(apiUrl('/admin/cloud-verify/companies/:id'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.company.manage');
    if (session instanceof Response) return session;
    const company = findCompany(param(raw, 'id'));
    if (!company) return companyNotFound(param(raw, 'id'));
    const stale = preconditionFailed(request, companyEtag(company));
    if (stale) return stale;
    const body = await bodyOf(request);
    const invalid = validateCompany(body, false);
    if (invalid) return invalid;
    Object.assign(company, { name: textOf(body.name), ...companyDetails(body) });
    company.version += 1;
    return noContent(companyEtag(company));
  }),

  http.post(
    apiUrl('/admin/cloud-verify/companies/:id/disable'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.manage');
      if (session instanceof Response) return session;
      const company = findCompany(param(raw, 'id'));
      if (!company) return companyNotFound(param(raw, 'id'));
      const reason = await reasonOf(request);
      if (reason instanceof Response) return reason;
      // Disabling a disabled company succeeds and keeps the first reason.
      if (company.status === 'Active') {
        company.status = 'Disabled';
        company.statusReason = reason;
        company.statusChangedAt = nowIso();
        company.statusChangedBy = session.userId;
        company.version += 1;
      }
      return noContent();
    },
  ),

  http.post(
    apiUrl('/admin/cloud-verify/companies/:id/enable'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.manage');
      if (session instanceof Response) return session;
      const company = findCompany(param(raw, 'id'));
      if (!company) return companyNotFound(param(raw, 'id'));
      if (company.status === 'Disabled') {
        company.status = 'Active';
        company.statusReason = null;
        company.statusChangedAt = nowIso();
        company.statusChangedBy = session.userId;
        company.version += 1;
      }
      return noContent();
    },
  ),

  http.post(
    apiUrl('/admin/cloud-verify/companies/:id/server'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.server.manage');
      if (session instanceof Response) return session;
      const company = findCompany(param(raw, 'id'));
      if (!company) return companyNotFound(param(raw, 'id'));
      const connectionString = textOf((await bodyOf(request)).connectionString);
      if (!connectionString) return validationFailed(required('ConnectionString'));
      const server = /(?:^|;)\s*(?:server|data source)\s*=\s*([^;]+)/i.exec(connectionString)?.[1];
      if (!server?.trim()) {
        return problem(
          400,
          `${PREFIX}invalid_connection_string`,
          'The connection string is not a valid SQL Server connection string with a server.',
        );
      }
      // Only the server's address is kept; the login in the string is dropped, as the API never returns it.
      company.server = {
        serverDisplay: server.trim(),
        secretChangedAt: nowIso(),
        secretChangedBy: session.userId,
      };
      company.version += 1;
      return noContent();
    },
  ),
];

// ---------- databases ----------

const nameTaken = (companyId: string, name: string, exceptId?: string): boolean =>
  mockDb.companyDatabases.some(
    (d) =>
      d.companyId === companyId &&
      d.id !== exceptId &&
      d.databaseName.toLowerCase() === name.toLowerCase(),
  );

const databaseNameTaken = (name: string): Response =>
  problem(
    409,
    `${PREFIX}database_name_taken`,
    `The database '${name}' is already listed for this company.`,
    { params: { databaseName: name } },
  );

const databaseHandlers = [
  http.post(
    apiUrl('/admin/cloud-verify/companies/:id/databases'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.manage');
      if (session instanceof Response) return session;
      const company = findCompany(param(raw, 'id'));
      if (!company) return companyNotFound(param(raw, 'id'));
      return idempotent(request, `databases:${company.id}`, (body) => {
        const errors = new Errors();
        errors.require('Code', textOf(body.code));
        errors.require('DatabaseName', textOf(body.databaseName));
        errors.require('Label', textOf(body.label));
        const invalid = errors.response;
        if (invalid) return invalid;
        const code = textOf(body.code).toUpperCase();
        const databaseName = textOf(body.databaseName);
        if (mockDb.companyDatabases.some((d) => d.companyId === company.id && d.code === code)) {
          return problem(
            409,
            `${PREFIX}database_code_taken`,
            `The database code '${code}' is already in use in this company.`,
            { params: { code } },
          );
        }
        if (nameTaken(company.id, databaseName)) return databaseNameTaken(databaseName);
        const id = `db-${slugOf(company.code)}-${slugOf(code)}`;
        mockDb.companyDatabases.push({
          companyId: company.id,
          id,
          code,
          databaseName,
          label: textOf(body.label),
          isActive: true,
          version: 1,
        });
        return created(id);
      });
    },
  ),

  http.get(
    apiUrl('/admin/cloud-verify/companies/:id/databases/:databaseId'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.view');
      if (session instanceof Response) return session;
      const database = findDatabase(param(raw, 'id'), param(raw, 'databaseId'));
      if (!database) return databaseNotFound(param(raw, 'databaseId'));
      return HttpResponse.json(toDatabaseResponse(database), {
        headers: { ETag: databaseEtag(database) },
      });
    },
  ),

  http.put(
    apiUrl('/admin/cloud-verify/companies/:id/databases/:databaseId'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.manage');
      if (session instanceof Response) return session;
      if (!findCompany(param(raw, 'id'))) return companyNotFound(param(raw, 'id'));
      const database = findDatabase(param(raw, 'id'), param(raw, 'databaseId'));
      if (!database) return databaseNotFound(param(raw, 'databaseId'));
      const stale = preconditionFailed(request, databaseEtag(database));
      if (stale) return stale;
      const body = await bodyOf(request);
      const errors = new Errors();
      errors.require('DatabaseName', textOf(body.databaseName));
      errors.require('Label', textOf(body.label));
      if (typeof body.isActive !== 'boolean') errors.add('IsActive', requiredMessage('IsActive'));
      const invalid = errors.response;
      if (invalid) return invalid;
      const databaseName = textOf(body.databaseName);
      if (nameTaken(database.companyId, databaseName, database.id)) {
        return databaseNameTaken(databaseName);
      }
      database.databaseName = databaseName;
      database.label = textOf(body.label);
      database.isActive = body.isActive === true;
      database.version += 1;
      return noContent(databaseEtag(database));
    },
  ),
];

// ---------- catalogue ----------

function validateNamed(body: Record<string, unknown>, withCode: boolean): Response | null {
  const errors = new Errors();
  if (withCode) errors.require('Code', textOf(body.code));
  errors.require('Name', textOf(body.name));
  if (body.sortOrder !== undefined && body.sortOrder !== null && intOf(body.sortOrder) === null) {
    errors.add('SortOrder', "The 'SortOrder' field must be a whole number.");
  }
  return errors.response;
}

const sortOrderOf = (value: unknown): number => intOf(value) ?? 0;

const catalogueHandlers = [
  http.get(apiUrl('/admin/cloud-verify/apps'), async ({ request }) => {
    await delay();
    const session = authorize(request, 'cloudverify.company.view');
    if (session instanceof Response) return session;
    const apps = [...mockDb.catalogueApps].sort(bySortOrder);
    return HttpResponse.json(apps.map(toAppResponse));
  }),

  http.post(apiUrl('/admin/cloud-verify/apps'), async ({ request }) => {
    await delay();
    const session = authorize(request, 'cloudverify.catalog.manage');
    if (session instanceof Response) return session;
    const body = await bodyOf(request);
    const invalid = validateNamed(body, true);
    if (invalid) return invalid;
    const code = textOf(body.code).toLowerCase();
    if (RESERVED_APP_CODES.includes(code)) {
      return problem(400, `${PREFIX}app_code_reserved`, 'This app code is reserved.');
    }
    if (mockDb.catalogueApps.some((a) => a.code === code)) {
      return problem(409, `${PREFIX}app_code_taken`, `The app code '${code}' is already in use.`, {
        params: { code },
      });
    }
    const id = `app-${slugOf(code)}`;
    mockDb.catalogueApps.push({
      id,
      code,
      name: textOf(body.name),
      description: optionalText(body.description),
      sortOrder: sortOrderOf(body.sortOrder),
      isActive: true,
      minAppVersion: null,
      latestAppVersion: null,
      modules: [],
      version: 1,
    });
    mockDb.appRoutes[id] = { routes: [], version: 1 };
    return created(id);
  }),

  http.get(apiUrl('/admin/cloud-verify/apps/:id'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.company.view');
    if (session instanceof Response) return session;
    const app = findApp(param(raw, 'id'));
    if (!app) return appNotFound(param(raw, 'id'));
    return HttpResponse.json(toAppResponse(app), { headers: { ETag: appEtag(app) } });
  }),

  http.put(apiUrl('/admin/cloud-verify/apps/:id'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.catalog.manage');
    if (session instanceof Response) return session;
    const app = findApp(param(raw, 'id'));
    if (!app) return appNotFound(param(raw, 'id'));
    const stale = preconditionFailed(request, appEtag(app));
    if (stale) return stale;
    const body = await bodyOf(request);
    const invalid = validateNamed(body, false);
    if (invalid) return invalid;
    if (typeof body.isActive !== 'boolean') return validationFailed(required('IsActive'));
    app.name = textOf(body.name);
    app.description = optionalText(body.description);
    app.sortOrder = sortOrderOf(body.sortOrder);
    app.isActive = body.isActive;
    app.minAppVersion = optionalText(body.minAppVersion);
    app.latestAppVersion = optionalText(body.latestAppVersion);
    app.version += 1;
    return noContent(appEtag(app));
  }),

  http.post(apiUrl('/admin/cloud-verify/apps/:id/modules'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.catalog.manage');
    if (session instanceof Response) return session;
    const app = findApp(param(raw, 'id'));
    if (!app) return appNotFound(param(raw, 'id'));
    const body = await bodyOf(request);
    const invalid = validateNamed(body, true);
    if (invalid) return invalid;
    // A module's code is stored as `{app code}.{code}` (`stock` of `warehouse` is `warehouse.stock`).
    const code = `${app.code}.${textOf(body.code)}`;
    if (app.modules.some((m) => m.code.toLowerCase() === code.toLowerCase())) {
      return problem(
        409,
        `${PREFIX}app_module_code_taken`,
        `The module code '${code}' is already in use in this app.`,
        { params: { code } },
      );
    }
    const id = `mod-${slugOf(code)}`;
    app.modules.push({
      id,
      code,
      name: textOf(body.name),
      sortOrder: sortOrderOf(body.sortOrder),
      isActive: true,
      version: 1,
    });
    return created(id);
  }),

  http.get(
    apiUrl('/admin/cloud-verify/apps/:id/modules/:moduleId'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.view');
      if (session instanceof Response) return session;
      const app = findApp(param(raw, 'id'));
      if (!app) return appNotFound(param(raw, 'id'));
      const module = app.modules.find((m) => m.id === param(raw, 'moduleId'));
      if (!module) return moduleNotFound(param(raw, 'moduleId'));
      return HttpResponse.json(toModuleItem(module), { headers: { ETag: moduleEtag(module) } });
    },
  ),

  http.put(
    apiUrl('/admin/cloud-verify/apps/:id/modules/:moduleId'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.catalog.manage');
      if (session instanceof Response) return session;
      const app = findApp(param(raw, 'id'));
      if (!app) return appNotFound(param(raw, 'id'));
      const module = app.modules.find((m) => m.id === param(raw, 'moduleId'));
      if (!module) return moduleNotFound(param(raw, 'moduleId'));
      const stale = preconditionFailed(request, moduleEtag(module));
      if (stale) return stale;
      const body = await bodyOf(request);
      const invalid = validateNamed(body, false);
      if (invalid) return invalid;
      if (typeof body.isActive !== 'boolean') return validationFailed(required('IsActive'));
      module.name = textOf(body.name);
      module.sortOrder = sortOrderOf(body.sortOrder);
      module.isActive = body.isActive;
      module.version += 1;
      return noContent(moduleEtag(module));
    },
  ),

  http.get(apiUrl('/admin/cloud-verify/apps/:id/routes'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.company.view');
    if (session instanceof Response) return session;
    const app = findApp(param(raw, 'id'));
    if (!app) return appNotFound(param(raw, 'id'));
    const routes = (mockDb.appRoutes[app.id]?.routes ?? []).map((route) => ({
      ...route,
      moduleCode: app.modules.find((m) => m.id === route.moduleId)?.code ?? null,
    }));
    return HttpResponse.json({ routes } satisfies AppRoutesResponse, {
      headers: { ETag: routesEtag(app.id) },
    });
  }),

  http.put(apiUrl('/admin/cloud-verify/apps/:id/routes'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.catalog.manage');
    if (session instanceof Response) return session;
    const app = findApp(param(raw, 'id'));
    if (!app) return appNotFound(param(raw, 'id'));
    const stale = preconditionFailed(request, routesEtag(app.id));
    if (stale) return stale;
    const body = await bodyOf(request);
    if (!Array.isArray(body.routes)) return validationFailed(required('Routes'));

    const errors = new Errors();
    const routes: RouteItem[] = [];
    (body.routes as unknown[]).forEach((entry, index) => {
      const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const field = `Routes[${String(index)}]`;
      errors.require(`${field}.PathPrefix`, textOf(item.pathPrefix));
      const limits = { TimeoutSeconds: item.timeoutSeconds, MaxBodyKb: item.maxBodyKb };
      for (const [name, limit] of Object.entries(limits)) {
        const n = intOf(limit);
        if (limit !== null && limit !== undefined && (n === null || n <= 0)) {
          errors.add(`${field}.${name}`, 'The limit must be a positive whole number.');
        }
      }
      routes.push({
        pathPrefix: textOf(item.pathPrefix),
        moduleId: optionalText(item.moduleId),
        moduleCode: null,
        timeoutSeconds: intOf(item.timeoutSeconds),
        maxBodyKb: intOf(item.maxBodyKb),
        isActive: item.isActive !== false,
      });
    });
    const invalid = errors.response;
    if (invalid) return invalid;

    const seen = new Set<string>();
    for (const route of routes) {
      const prefix = route.pathPrefix.toLowerCase();
      if (seen.has(prefix)) {
        return problem(
          409,
          `${PREFIX}route_prefix_taken`,
          `The path prefix '${route.pathPrefix}' is listed more than once.`,
          { params: { prefix: route.pathPrefix } },
        );
      }
      seen.add(prefix);
    }
    for (const route of routes) {
      if (route.moduleId && !app.modules.some((m) => m.id === route.moduleId)) {
        return moduleNotFound(route.moduleId);
      }
    }
    mockDb.appRoutes[app.id] = {
      routes: routes.map((route) => ({
        ...route,
        moduleCode: app.modules.find((m) => m.id === route.moduleId)?.code ?? null,
      })),
      version: (mockDb.appRoutes[app.id]?.version ?? 0) + 1,
    };
    return noContent(routesEtag(app.id));
  }),
];

// ---------- subscriptions ----------

interface SubscriptionInput {
  databaseId: string;
  startDate: string;
  expiryDate: string | null;
  maxUsers: number | null;
  moduleIds: string[];
}

/** Validates a subscribe or update body: field errors, then the period (both 400). */
function readSubscription(
  body: Record<string, unknown>,
  withApp: boolean,
): SubscriptionInput | Response {
  const errors = new Errors();
  if (withApp) errors.require('AppId', textOf(body.appId));
  errors.require('DatabaseId', textOf(body.databaseId));
  const startDate = body.startDate;
  if (!isDate(startDate)) {
    errors.add('StartDate', "The 'StartDate' field must be a date (yyyy-mm-dd).");
  }
  const expiry = body.expiryDate;
  if (expiry !== null && expiry !== undefined && !isDate(expiry)) {
    errors.add('ExpiryDate', "The 'ExpiryDate' field must be a date (yyyy-mm-dd).");
  }
  const rawMax = body.maxUsers;
  const maxUsers = intOf(rawMax);
  if (rawMax !== null && rawMax !== undefined && (maxUsers === null || maxUsers < 1)) {
    errors.add('MaxUsers', "The 'MaxUsers' field must be a whole number of at least 1.");
  }
  const moduleIds = Array.isArray(body.moduleIds)
    ? (body.moduleIds as unknown[]).filter((id): id is string => typeof id === 'string')
    : [];
  if (moduleIds.length === 0) errors.add('ModuleIds', requiredMessage('ModuleIds'));
  const invalid = errors.response;
  if (invalid) return invalid;
  if (typeof expiry === 'string' && typeof startDate === 'string' && expiry < startDate) {
    return problem(
      400,
      `${PREFIX}invalid_subscription_period`,
      'The subscription must not expire before it starts.',
    );
  }
  return {
    databaseId: textOf(body.databaseId),
    startDate: typeof startDate === 'string' ? startDate : '',
    expiryDate: typeof expiry === 'string' ? expiry : null,
    maxUsers,
    moduleIds,
  };
}

const databaseInactive = (code: string): Response =>
  problem(
    409,
    `${PREFIX}database_inactive`,
    `The database '${code}' is switched off, so no app can use it.`,
    { params: { code } },
  );

const subscriptionHandlers = [
  http.post(apiUrl('/admin/cloud-verify/companies/:id/apps'), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, 'cloudverify.subscription.manage');
    if (session instanceof Response) return session;
    const body = await bodyOf(request);
    const input = readSubscription(body, true);
    if (input instanceof Response) return input;
    const company = findCompany(param(raw, 'id'));
    if (!company) return companyNotFound(param(raw, 'id'));
    const app = findApp(textOf(body.appId));
    if (!app) return appNotFound(textOf(body.appId));
    const database = findDatabase(company.id, input.databaseId);
    if (!database) return databaseNotFound(input.databaseId);
    const foreign = input.moduleIds.find((id) => !app.modules.some((m) => m.id === id));
    if (foreign) return moduleNotFound(foreign);
    if (mockDb.companyApps.some((s) => s.companyId === company.id && s.appId === app.id)) {
      return problem(
        409,
        `${PREFIX}app_already_subscribed`,
        `The company already subscribes to the app '${app.code}'.`,
        { params: { code: app.code } },
      );
    }
    if (!app.isActive) {
      return problem(
        409,
        `${PREFIX}app_inactive`,
        `The app '${app.code}' is not active, so no company can subscribe to it.`,
        { params: { code: app.code } },
      );
    }
    if (!database.isActive) return databaseInactive(database.code);
    const id = `capp-${slugOf(company.code)}-${slugOf(app.code)}`;
    mockDb.companyApps.push({
      companyId: company.id,
      id,
      appId: app.id,
      ...input,
      status: 'Active',
      statusReason: null,
      version: 1,
    });
    return created(id);
  }),

  http.get(
    apiUrl('/admin/cloud-verify/companies/:id/apps/:companyAppId'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.company.view');
      if (session instanceof Response) return session;
      const subscription = findSubscription(param(raw, 'id'), param(raw, 'companyAppId'));
      if (!subscription) return subscriptionNotFound(param(raw, 'companyAppId'));
      return HttpResponse.json(toCompanyAppResponse(subscription), {
        headers: { ETag: subscriptionEtag(subscription) },
      });
    },
  ),

  http.put(
    apiUrl('/admin/cloud-verify/companies/:id/apps/:companyAppId'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.subscription.manage');
      if (session instanceof Response) return session;
      const company = findCompany(param(raw, 'id'));
      if (!company) return companyNotFound(param(raw, 'id'));
      const subscription = findSubscription(company.id, param(raw, 'companyAppId'));
      if (!subscription) return subscriptionNotFound(param(raw, 'companyAppId'));
      const stale = preconditionFailed(request, subscriptionEtag(subscription));
      if (stale) return stale;
      const input = readSubscription(await bodyOf(request), false);
      if (input instanceof Response) return input;
      const app = findApp(subscription.appId);
      const database = findDatabase(company.id, input.databaseId);
      if (!database) return databaseNotFound(input.databaseId);
      const foreign = input.moduleIds.find((id) => !app?.modules.some((m) => m.id === id));
      if (foreign) return moduleNotFound(foreign);
      // A database that was switched off keeps serving a subscription that already uses it.
      if (!database.isActive && database.id !== subscription.databaseId) {
        return databaseInactive(database.code);
      }
      Object.assign(subscription, input);
      subscription.version += 1;
      // Member grants of a module no longer bought go in the same save; a grant left with no module goes too.
      mockDb.memberGrants = mockDb.memberGrants.flatMap((grant) => {
        if (grant.companyAppId !== subscription.id) return [grant];
        const moduleIds = grant.moduleIds.filter((id) => input.moduleIds.includes(id));
        return moduleIds.length > 0 ? [{ ...grant, moduleIds }] : [];
      });
      return noContent(subscriptionEtag(subscription));
    },
  ),

  http.post(
    apiUrl('/admin/cloud-verify/companies/:id/apps/:companyAppId/disable'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.subscription.manage');
      if (session instanceof Response) return session;
      if (!findCompany(param(raw, 'id'))) return companyNotFound(param(raw, 'id'));
      const subscription = findSubscription(param(raw, 'id'), param(raw, 'companyAppId'));
      if (!subscription) return subscriptionNotFound(param(raw, 'companyAppId'));
      const reason = await reasonOf(request);
      if (reason instanceof Response) return reason;
      subscription.status = 'Disabled';
      subscription.statusReason = reason;
      subscription.version += 1;
      return noContent();
    },
  ),

  http.post(
    apiUrl('/admin/cloud-verify/companies/:id/apps/:companyAppId/enable'),
    async ({ request, params: raw }) => {
      await delay();
      const session = authorize(request, 'cloudverify.subscription.manage');
      if (session instanceof Response) return session;
      if (!findCompany(param(raw, 'id'))) return companyNotFound(param(raw, 'id'));
      const subscription = findSubscription(param(raw, 'id'), param(raw, 'companyAppId'));
      if (!subscription) return subscriptionNotFound(param(raw, 'companyAppId'));
      subscription.status = 'Active';
      subscription.statusReason = null;
      subscription.version += 1;
      return noContent();
    },
  ),
];

export const consoleCompaniesHandlers = [
  ...companyHandlers,
  ...databaseHandlers,
  ...catalogueHandlers,
  ...subscriptionHandlers,
];
