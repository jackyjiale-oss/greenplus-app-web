import { delay, http, HttpResponse } from 'msw';

import type { MyCompanyResponse } from '@/api/generated/model';

import { apiUrl } from '../api-url';
import { mockDb } from '../db';
import { requireSession } from '../session';

export const myCompaniesHandlers = [
  http.get(apiUrl('/cloud-verify/me/companies'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;

    const companies: MyCompanyResponse[] = mockDb.companyMembers
      .filter((membership) => membership.userId === session.userId)
      .flatMap((membership) => {
        const company = mockDb.companies.find((c) => c.id === membership.companyId);
        return company
          ? [
              {
                companyId: company.id,
                code: company.code,
                name: company.name,
                memberType: membership.memberType,
                isActive: membership.status === 'Active' && company.status === 'Active',
              },
            ]
          : [];
      });
    return HttpResponse.json(companies);
  }),
];
