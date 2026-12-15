import { queryOptions } from '@tanstack/react-query';

import { listMyCompanies } from '@/api/generated/endpoints/cloud-verification/cloud-verification';

import type { AdministeredCompany } from '../types';

/** The cache key of the signed-in user's company memberships. */
export const myCompaniesQueryKey = ['me', 'companies'] as const;

/** The companies the signed-in user administers: active `CompanyAdmin` memberships only. */
export function myCompaniesQueryOptions() {
  return queryOptions({
    queryKey: myCompaniesQueryKey,
    queryFn: async ({ signal }): Promise<AdministeredCompany[]> => {
      const memberships = await listMyCompanies(undefined, signal);
      return memberships
        .filter((m) => m.memberType === 'CompanyAdmin' && m.isActive)
        .map((m) => ({ id: m.companyId, code: m.code, name: m.name }));
    },
  });
}
