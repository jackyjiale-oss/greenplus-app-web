import { describe, expect, it } from 'vitest';

import type {
  CompanyAppResponse,
  CompanyDeviceListItemResponse,
  CompanyMemberResponse,
  CursorPageOfCompanyMemberListItemResponse,
} from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

const base = '/cloud-verify/companies/company-a';

function call(key: MockUserKey, path: string, method = 'GET', body?: unknown) {
  return fetch(apiUrl(`${base}${path}`), {
    method,
    headers: {
      authorization: `Bearer ${signInMock(key).accessToken}`,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const admin = (path: string, method = 'GET', body?: unknown) =>
  call('companyadmin', path, method, body);

async function code(response: Response): Promise<string | undefined> {
  return ((await response.json()) as { code?: string }).code;
}

describe('company admin mock handlers', () => {
  it('companyadmin lists company-a members, oldest first, 26 in total', async () => {
    const page = (await (
      await admin('/members?pageSize=50&includeTotalCount=true')
    ).json()) as CursorPageOfCompanyMemberListItemResponse;
    expect(page.totalCount).toBe(26);
    expect(page.items[0]?.memberType).toBe('CompanyAdmin');
    const dates = page.items.map((m) => m.createdAt);
    expect(dates).toEqual([...dates].sort());

    const newest = (await (
      await admin('/members?pageSize=50&sort=-createdAt')
    ).json()) as CursorPageOfCompanyMemberListItemResponse;
    expect(newest.items[0]?.email).toBe('user24@acme.test');
  });

  it('memberType=CompanyAdmin returns one', async () => {
    const page = (await (
      await admin('/members?memberType=CompanyAdmin')
    ).json()) as CursorPageOfCompanyMemberListItemResponse;
    expect(page.items).toHaveLength(1);
  });

  it('staff gets 403 cloudverify.not_company_admin', async () => {
    const response = await call('staff', '/members');
    expect(response.status).toBe(403);
    expect(await code(response)).toBe('cloudverify.not_company_admin');
  });

  it('lists apps with seatsUsed computed from grants', async () => {
    const apps = (await (await admin('/apps')).json()) as CompanyAppResponse[];
    expect(apps.map((a) => [a.appCode, a.seatsUsed, a.maxUsers])).toEqual([
      ['WH', 3, 3],
      ['HR', 1, null],
    ]);
  });

  it('returns a member with its grants', async () => {
    const member = (await (
      await admin('/members/member-a-user01')
    ).json()) as CompanyMemberResponse;
    expect(member.apps).toHaveLength(1);
    expect(member.apps[0]?.modules.map((m) => m.code)).toEqual(['RECEIVING', 'PICKING']);
  });

  it('adding a CompanyAdmin is 403 company_admin_requires_admin', async () => {
    const response = await admin('/members', 'POST', {
      email: 'new@acme.test',
      displayName: 'New',
      memberType: 'CompanyAdmin',
      employeeCode: null,
    });
    expect(response.status).toBe(403);
    expect(await code(response)).toBe('cloudverify.company_admin_requires_admin');
  });

  it('adds an AppUser, and an existing email is 409 already_member', async () => {
    const body = {
      email: 'fresh@acme.test',
      displayName: 'Fresh',
      memberType: 'AppUser',
      employeeCode: null,
    };
    const created = await admin('/members', 'POST', body);
    expect(created.status).toBe(201);
    const again = await admin('/members', 'POST', { ...body, email: 'USER01@acme.test' });
    expect(again.status).toBe(409);
    expect(await code(again)).toBe('cloudverify.already_member');
  });

  it('disabling yourself is 409 cannot_disable_self', async () => {
    const response = await admin('/members/member-a-companyadmin/disable', 'POST', {
      reason: 'Test',
    });
    expect(response.status).toBe(409);
    expect(await code(response)).toBe('cloudverify.cannot_disable_self');
  });

  it('disables and enables a member', async () => {
    expect((await admin('/members/member-a-user05/disable', 'POST', { reason: 'x' })).status).toBe(
      204,
    );
    expect(mockDb.companyMembers.find((m) => m.id === 'member-a-user05')?.status).toBe('Disabled');
    expect((await admin('/members/member-a-user05/enable', 'POST')).status).toBe(204);
    expect(mockDb.companyMembers.find((m) => m.id === 'member-a-user05')?.status).toBe('Active');
  });

  it('a fourth WH grant is 409 seat_limit_reached and replacing an existing grant is not', async () => {
    const grant = (member: string, moduleIds: string[]) =>
      admin(`/members/${member}/apps/capp-a-wh/grant`, 'POST', { moduleIds, expiryDate: null });
    const full = await grant('member-a-user04', ['mod-wh-receiving']);
    expect(full.status).toBe(409);
    expect(await code(full)).toBe('cloudverify.seat_limit_reached');

    expect((await grant('member-a-user01', ['mod-wh-receiving'])).status).toBe(204);
    const grants = mockDb.memberGrants.filter(
      (g) => g.memberId === 'member-a-user01' && g.companyAppId === 'capp-a-wh',
    );
    expect(grants).toHaveLength(1);
    expect(grants[0]?.moduleIds).toEqual(['mod-wh-receiving']);
  });

  it('granting an unknown module is 400 module_not_subscribed', async () => {
    const response = await admin('/members/member-a-user04/apps/capp-a-hr/grant', 'POST', {
      moduleIds: ['mod-nope'],
      expiryDate: null,
    });
    expect(response.status).toBe(400);
    expect(await code(response)).toBe('cloudverify.module_not_subscribed');
  });

  it('revokes a grant, and revoking a missing one is 404 access_not_found', async () => {
    const path = '/members/member-a-user03/apps/capp-a-hr';
    expect((await admin(path, 'DELETE')).status).toBe(204);
    const again = await admin(path, 'DELETE');
    expect(again.status).toBe(404);
    expect(await code(again)).toBe('cloudverify.access_not_found');
  });

  it('reject without a reason is 400 with errors.Reason', async () => {
    const response = await admin('/members/member-a-user01/devices/device-a-01/reject', 'POST', {
      reason: '',
    });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { code: string; errors: Record<string, string[]> };
    expect(body.code).toBe('validation.failed');
    expect(body.errors.Reason).toBeDefined();
  });

  it('rejecting an approved device is 409 device_not_pending', async () => {
    const response = await admin(
      '/members/member-a-superadmin/devices/device-a-05/reject',
      'POST',
      {
        reason: 'No',
      },
    );
    expect(response.status).toBe(409);
    expect(await code(response)).toBe('cloudverify.device_not_pending');
  });

  it('approves, disables and enables a device', async () => {
    const path = '/members/member-a-user01/devices/device-a-01';
    expect((await admin(`${path}/approve`, 'POST')).status).toBe(204);
    expect((await admin(`${path}/disable`, 'POST', { reason: 'Lost' })).status).toBe(204);
    expect(mockDb.companyDevices.find((d) => d.id === 'device-a-01')?.status).toBe('Disabled');
    expect((await admin(`${path}/enable`, 'POST')).status).toBe(204);
    expect(mockDb.companyDevices.find((d) => d.id === 'device-a-01')?.status).toBe('Approved');
  });

  it('devices status=Pending returns 4, newest first', async () => {
    const devices = (await (
      await admin('/devices?status=Pending')
    ).json()) as CompanyDeviceListItemResponse[];
    expect(devices).toHaveLength(4);
    const times = devices.map((d) => d.requestedAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('keeps companies apart', async () => {
    const response = await fetch(apiUrl('/cloud-verify/companies/company-b/devices'), {
      headers: { authorization: `Bearer ${signInMock('companyadmin').accessToken}` },
    });
    expect(((await response.json()) as unknown[]).length).toBe(1);
  });
});
