import { useQuery } from '@tanstack/react-query';

import { companyDevicesQueryOptions } from '../api/company-devices';

/** How many devices wait for approval (at most 200, the list's cap). `undefined` until loaded. */
export function usePendingDeviceCount(companyId: string) {
  const query = useQuery(companyDevicesQueryOptions(companyId, 'Pending'));
  return { count: query.data?.length, query };
}
