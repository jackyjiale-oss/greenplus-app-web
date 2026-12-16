import { describe, expect, it } from 'vitest';

import type {
  AppResponse,
  AppRoutesResponse,
  CompanyAppResponse,
  CompanyResponse,
  CreatedResponse,
  CursorPageOfCompanyListItemResponse,
} from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

const base = '/admin/cloud-verify';

function call(
  key: MockUserKey,
  path: string,
  method = 'GET',
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return fetch(apiUrl(`${base}${path}`), {
    method,
    headers: {
      authorization: `Bearer ${signInMock(key).accessToken}`,
      'content-type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const sa = (path: string, method = 'GET', body?: unknown, headers?: Record<string, string>) =>
  call('superadmin', path, method, body, headers);

async function problemOf(response: Response) {
  return (await response.json()) as {
    code?: string;
    errors?: Record<string, string[]>;
    params?: Record<string, string>;
  };
}

const NEW_COMPANY = { code: ' neo ', name: 'Neo Works', registrationNumber: null };

describe('console company, catalogue and subscription mock handlers', () => {
  it('superadmin lists 25 companies by name, 10 per page', async () => {
    const response = await sa('/companies?pageSize=10&includeTotalCount=true');
    const page = (await response.json()) as CursorPageOfCompanyListItemResponse;
    expect(page.totalCount).toBe(25);
    expect(page.items).toHaveLength(10);
    expect(page.items[0]?.name).toBe('Acme Sdn Bhd');
    expect(page.items[1]?.name).toBe('Beta Trading');
    expect(page.nextCursor).not.toBeNull();
    const names = page.items.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    const newest = (await (
      await sa('/companies?sort=-createdAt&pageSize=2')
    ).json()) as CursorPageOfCompanyListItemResponse;
    expect(newest.items[0]?.code).toBe('C23');
    const disabled = (await (
      await sa('/companies?status=Disabled')
    ).json()) as CursorPageOfCompanyListItemResponse;
    expect(disabled.items.map((c) => c.code)).toEqual(['C07']);
  });

  it('search=acm returns Acme', async () => {
    const page = (await (
      await sa('/companies?search=acm')
    ).json()) as CursorPageOfCompanyListItemResponse;
    expect(page.items.map((c) => c.code)).toEqual(['ACME']);
  });

  it('staff gets 403 on the companies list', async () => {
    const response = await call('staff', '/companies');
    expect(response.status).toBe(403);
  });

  it('creating code " neo " stores NEO, and the same Idempotency-Key returns the same id', async () => {
    const headers = { 'Idempotency-Key': 'key-1' };
    const first = await sa('/companies', 'POST', NEW_COMPANY, headers);
    expect(first.status).toBe(201);
    const { id } = (await first.json()) as CreatedResponse;
    expect(mockDb.companies.find((c) => c.id === id)?.code).toBe('NEO');

    const again = await sa('/companies', 'POST', NEW_COMPANY, headers);
    expect(again.status).toBe(201);
    expect(((await again.json()) as CreatedResponse).id).toBe(id);
    expect(mockDb.companies.filter((c) => c.code === 'NEO')).toHaveLength(1);

    const other = await sa('/companies', 'POST', { ...NEW_COMPANY, name: 'Other' }, headers);
    expect(other.status).toBe(422);
  });

  it('an existing code is 409 company_code_taken', async () => {
    const response = await sa('/companies', 'POST', { code: 'acme', name: 'Another Acme' });
    expect(response.status).toBe(409);
    expect((await problemOf(response)).code).toBe('cloudverify.company_code_taken');
  });

  it('a stale If-Match on a company update is 412', async () => {
    const detail = await sa('/companies/company-a');
    const etag = detail.headers.get('etag');
    expect(etag).toBe('"company-company-a-1"');
    const body = { name: 'Acme Renamed', email: null };

    const ok = await sa('/companies/company-a', 'PUT', body, { 'If-Match': etag ?? '' });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('etag')).toBe('"company-company-a-2"');

    const stale = await sa('/companies/company-a', 'PUT', body, { 'If-Match': etag ?? '' });
    expect(stale.status).toBe(412);
    expect((await problemOf(stale)).code).toBe('concurrency.precondition_failed');
  });

  it('a connection string without a server is 400 invalid_connection_string', async () => {
    const response = await sa('/companies/company-b/server', 'POST', {
      connectionString: 'User Id=sa;Password=secret',
    });
    expect(response.status).toBe(400);
    expect((await problemOf(response)).code).toBe('cloudverify.invalid_connection_string');

    const ok = await sa('/companies/company-b/server', 'POST', {
      connectionString: 'data source=sql02.greenplus.test,1433;User Id=sa;Password=secret',
    });
    expect(ok.status).toBe(204);
    const detail = (await (await sa('/companies/company-b')).json()) as CompanyResponse;
    expect(detail.server?.serverDisplay).toBe('sql02.greenplus.test,1433');
  });

  it('the company detail never contains the connection string', async () => {
    await sa('/companies/company-b/server', 'POST', {
      connectionString: 'Server=sql02.greenplus.test;Password=hunter2',
    });
    const text = await (await sa('/companies/company-b')).text();
    expect(text).not.toContain('hunter2');
    expect(text).not.toContain('Password');
    expect(JSON.stringify(mockDb)).not.toContain('hunter2');
  });

  it('subscribing to the inactive Sales Order app is 409 app_inactive', async () => {
    const response = await sa('/companies/company-b/apps', 'POST', {
      appId: 'app-sales',
      databaseId: 'db-beta-main',
      startDate: '2026-02-01',
      moduleIds: ['mod-sales-orders'],
    });
    expect(response.status).toBe(409);
    expect((await problemOf(response)).code).toBe('cloudverify.app_inactive');
  });

  it('removing Picking from Warehouse drops it from members grants', async () => {
    const before = (await (
      await sa('/companies/company-a/apps/capp-a-wh')
    ).json()) as CompanyAppResponse;
    expect(before.modules.map((m) => m.code)).toContain('warehouse.picking');
    const etag = (await sa('/companies/company-a/apps/capp-a-wh')).headers.get('etag');
    expect(etag).toBe('"subscription-capp-a-wh-1"');

    const response = await sa(
      '/companies/company-a/apps/capp-a-wh',
      'PUT',
      {
        databaseId: 'db-acme-main',
        startDate: '2026-01-01',
        expiryDate: '2027-01-01',
        maxUsers: 3,
        moduleIds: ['mod-wh-receiving', 'mod-wh-stocktake'],
      },
      { 'If-Match': etag ?? '' },
    );
    expect(response.status).toBe(204);
    const grants = mockDb.memberGrants.filter((g) => g.companyAppId === 'capp-a-wh');
    expect(grants.length).toBeGreaterThan(0);
    expect(grants.every((g) => !g.moduleIds.includes('mod-wh-picking'))).toBe(true);
    expect(grants.find((g) => g.memberId === 'member-a-user01')?.moduleIds).toEqual([
      'mod-wh-receiving',
    ]);
  });

  it('routes with a prefix listed twice are 409 route_prefix_taken', async () => {
    const detail = await sa('/apps/app-warehouse/routes');
    expect(detail.headers.get('etag')).toBe('"routes-app-warehouse-1"');
    expect(((await detail.json()) as AppRoutesResponse).routes).toHaveLength(3);

    const response = await sa('/apps/app-warehouse/routes', 'PUT', {
      routes: [
        {
          pathPrefix: 'stock',
          moduleId: null,
          timeoutSeconds: null,
          maxBodyKb: null,
          isActive: true,
        },
        {
          pathPrefix: 'STOCK',
          moduleId: null,
          timeoutSeconds: null,
          maxBodyKb: null,
          isActive: true,
        },
      ],
    });
    expect(response.status).toBe(409);
    const body = await problemOf(response);
    expect(body.code).toBe('cloudverify.route_prefix_taken');
    expect(body.params?.prefix).toBe('STOCK');

    const foreign = await sa('/apps/app-warehouse/routes', 'PUT', {
      routes: [
        {
          pathPrefix: 'x',
          moduleId: 'mod-hr-leave',
          timeoutSeconds: null,
          maxBodyKb: null,
          isActive: true,
        },
      ],
    });
    expect(foreign.status).toBe(404);
    expect((await problemOf(foreign)).code).toBe('cloudverify.app_module_not_found');
  });

  it('app code portal is 400 app_code_reserved', async () => {
    const response = await sa('/apps', 'POST', { code: 'Portal', name: 'Portal' });
    expect(response.status).toBe(400);
    expect((await problemOf(response)).code).toBe('cloudverify.app_code_reserved');
  });

  it('creates an app and a module with their derived codes, and reads them back in order', async () => {
    const created = await sa('/apps', 'POST', { code: ' Fleet ', name: 'Fleet', sortOrder: 0 });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as CreatedResponse;
    expect((await sa('/apps', 'POST', { code: 'fleet', name: 'Again' })).status).toBe(409);

    const module = await sa(`/apps/${id}/modules`, 'POST', { code: 'trips', name: 'Trips' });
    expect(module.status).toBe(201);
    const app = (await (await sa(`/apps/${id}`)).json()) as AppResponse;
    expect(app.code).toBe('fleet');
    expect(app.modules.map((m) => m.code)).toEqual(['fleet.trips']);
    expect((await sa(`/apps/${id}/modules`, 'POST', { code: 'trips', name: 'T' })).status).toBe(
      409,
    );

    const list = (await (await sa('/apps')).json()) as AppResponse[];
    expect(list.map((a) => a.code)).toEqual(['fleet', 'warehouse', 'hr', 'sales']);
  });

  it('disabling a disabled company keeps its first reason, and disable needs a reason', async () => {
    expect((await sa('/companies/company-07/disable', 'POST', {})).status).toBe(400);
    const missing = await problemOf(await sa('/companies/company-a/disable', 'POST', {}));
    expect(missing.code).toBe('validation.failed');
    expect(missing.errors?.Reason).toBeDefined();

    await sa('/companies/company-07/disable', 'POST', { reason: 'Again' });
    const detail = (await (await sa('/companies/company-07')).json()) as CompanyResponse;
    expect(detail.statusReason).toBe('Contract ended');
  });

  it('adds and updates a database, with taken codes and names refused', async () => {
    const added = await sa('/companies/company-b/databases', 'POST', {
      code: 'hr',
      databaseName: 'BETA_HR',
      label: 'HR',
    });
    expect(added.status).toBe(201);
    const { id } = (await added.json()) as CreatedResponse;
    const dup = await sa('/companies/company-b/databases', 'POST', {
      code: 'HR',
      databaseName: 'X',
      label: 'x',
    });
    expect((await problemOf(dup)).code).toBe('cloudverify.database_code_taken');
    const name = await sa('/companies/company-b/databases', 'POST', {
      code: 'OTHER',
      databaseName: 'beta_hr',
      label: 'x',
    });
    expect((await problemOf(name)).code).toBe('cloudverify.database_name_taken');

    const etag = (await sa(`/companies/company-b/databases/${id}`)).headers.get('etag');
    const off = await sa(
      `/companies/company-b/databases/${id}`,
      'PUT',
      { databaseName: 'BETA_HR', label: 'HR', isActive: false },
      { 'If-Match': etag ?? '' },
    );
    expect(off.status).toBe(204);
    const subscribe = await sa('/companies/company-b/apps', 'POST', {
      appId: 'app-hr',
      databaseId: id,
      startDate: '2026-02-01',
      moduleIds: ['mod-hr-leave'],
    });
    expect((await problemOf(subscribe)).code).toBe('cloudverify.database_inactive');
  });

  it('subscribes, refuses a bad period and a foreign module, and the company portal sees it', async () => {
    const body = {
      appId: 'app-hr',
      databaseId: 'db-beta-main',
      startDate: '2026-02-01',
      expiryDate: '2026-01-01',
      moduleIds: ['mod-hr-leave'],
    };
    const period = await sa('/companies/company-b/apps', 'POST', body);
    expect((await problemOf(period)).code).toBe('cloudverify.invalid_subscription_period');
    const foreign = await sa('/companies/company-b/apps', 'POST', {
      ...body,
      expiryDate: null,
      moduleIds: ['mod-wh-picking'],
    });
    expect(foreign.status).toBe(404);
    expect((await problemOf(foreign)).code).toBe('cloudverify.app_module_not_found');

    const ok = await sa('/companies/company-b/apps', 'POST', { ...body, expiryDate: null });
    expect(ok.status).toBe(201);
    const twice = await sa('/companies/company-b/apps', 'POST', { ...body, expiryDate: null });
    expect((await problemOf(twice)).code).toBe('cloudverify.app_already_subscribed');

    const portal = await fetch(apiUrl('/cloud-verify/companies/company-b/apps'), {
      headers: { authorization: `Bearer ${signInMock('superadmin').accessToken}` },
    });
    const apps = (await portal.json()) as CompanyAppResponse[];
    const hr = apps.find((a) => a.appCode === 'hr');
    expect(hr?.databaseCode).toBe('MAIN');
    expect(hr?.modules.map((m) => m.code)).toEqual(['hr.leave']);
  });
});
