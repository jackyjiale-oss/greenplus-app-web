import { useQuery } from '@tanstack/react-query';

import { companyAppsQueryOptions } from '../api/company-apps';

export function useCompanyApps(companyId: string) {
  return useQuery(companyAppsQueryOptions(companyId));
}
