import { queryOptions } from '@tanstack/react-query';

import { listCompanyApps } from '@/api/generated/endpoints/company-administration/company-administration';

import { companyAppsSchema } from '../schemas/company-app';
import type { CompanyApp } from '../types';

export const companyAppsQueryKey = (companyId: string) => ['company', companyId, 'apps'] as const;

/** The company's subscribed apps, parsed at the boundary. */
export function companyAppsQueryOptions(companyId: string) {
  return queryOptions({
    queryKey: companyAppsQueryKey(companyId),
    queryFn: async ({ signal }): Promise<CompanyApp[]> =>
      companyAppsSchema.parse(await listCompanyApps(companyId, undefined, signal)),
  });
}
