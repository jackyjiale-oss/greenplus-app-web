import { describe, expect, it } from 'vitest';

import type { MyCompanyResponse } from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { signInMock } from '@/mocks/session';

const get = (token?: string) =>
  fetch(apiUrl('/cloud-verify/me/companies'), {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

describe('GET /cloud-verify/me/companies', () => {
  it('companyadmin sees two CompanyAdmin memberships', async () => {
    const response = await get(signInMock('companyadmin').accessToken);

    expect(response.status).toBe(200);
    expect((await response.json()) as MyCompanyResponse[]).toEqual([
      {
        companyId: 'company-a',
        code: 'ACME',
        name: 'Acme Sdn Bhd',
        memberType: 'CompanyAdmin',
        isActive: true,
      },
      {
        companyId: 'company-b',
        code: 'BETA',
        name: 'Beta Trading',
        memberType: 'CompanyAdmin',
        isActive: true,
      },
    ]);
  });

  it('superadmin is an AppUser of company-a only', async () => {
    const body = (await (
      await get(signInMock('superadmin').accessToken)
    ).json()) as MyCompanyResponse[];
    expect(body).toMatchObject([{ companyId: 'company-a', memberType: 'AppUser' }]);
  });

  it('a plain user sees none, and an anonymous caller gets 401', async () => {
    expect(await (await get(signInMock('user').accessToken)).json()).toEqual([]);
    expect((await get()).status).toBe(401);
  });

  it('reports a membership disabled through the member endpoint as inactive', async () => {
    const reason = await fetch(
      apiUrl('/cloud-verify/companies/company-b/members/member-b-companyadmin/disable'),
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${signInMock('superadmin').accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ reason: 'Test' }),
      },
    );
    expect(reason.status).toBe(204);
    expect(mockDb.companyMembers.find((m) => m.id === 'member-b-companyadmin')?.status).toBe(
      'Disabled',
    );

    const body = (await (
      await get(signInMock('companyadmin').accessToken)
    ).json()) as MyCompanyResponse[];
    expect(body.find((c) => c.companyId === 'company-b')?.isActive).toBe(false);
  });
});
