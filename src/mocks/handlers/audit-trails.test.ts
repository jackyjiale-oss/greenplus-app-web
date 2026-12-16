import { describe, expect, it } from 'vitest';

import type { AuditTrailResponse, CursorPageOfAuditTrailResponse } from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

function call(query = '', key: MockUserKey = 'superadmin') {
  return fetch(apiUrl(`/admin/audit/trails${query}`), {
    headers: { authorization: `Bearer ${signInMock(key).accessToken}` },
  });
}

const pageOf = async (query = '') =>
  (await (await call(query)).json()) as CursorPageOfAuditTrailResponse & {
    items: (AuditTrailResponse & { changes: Record<string, unknown> })[];
  };

describe('audit trail mock handler', () => {
  it('action=created is 400 with errors.Action', async () => {
    const response = await call('?action=created');
    expect(response.status).toBe(400);
    const body = (await response.json()) as { errors?: Record<string, string[]> };
    expect(body.errors?.Action).toHaveLength(1);
  });

  it('lists 25 entries newest first, a minute apart, with changes as an object', async () => {
    const page = await pageOf('?pageSize=100');
    expect(page.items).toHaveLength(25);
    const times = page.items.map((e) => Date.parse(e.occurredAt));
    expect(times.every((t, i) => i === 0 || times[i - 1]! - t === 60_000)).toBe(true);
    expect(page.items[0]).toMatchObject({
      module: 'CloudVerify',
      entityType: 'Company',
      entityId: 'company-a',
      action: 'Updated',
      changes: { Name: { old: 'Acme', new: 'Acme Sdn Bhd' } },
    });
    expect(page.items.map((e) => `${e.entityType}/${e.action}`)).toEqual(
      expect.arrayContaining(['CompanyServer/Updated', 'User/Created', 'Role/SoftDeleted']),
    );
  });

  it('filters by entity type ignoring case, by action exactly, and by dates', async () => {
    const companies = await pageOf('?entityType=company&pageSize=100');
    expect(companies.items.length).toBeGreaterThan(0);
    expect(companies.items.every((e) => e.entityType === 'Company')).toBe(true);
    const created = await pageOf('?action=Created');
    expect(created.items.map((e) => e.entityType)).toEqual(['User']);
    expect((await call('?from=2026-12-11')).status).toBe(200);
    expect((await pageOf('?from=2026-12-11')).items).toEqual([]);
    const backwards = await call('?from=2026-12-10&to=2026-12-09');
    expect(backwards.status).toBe(400);
  });

  it('needs audit.trails.view', async () => {
    expect((await call('', 'staff')).status).toBe(403);
    expect((await fetch(apiUrl('/admin/audit/trails'))).status).toBe(401);
  });
});
