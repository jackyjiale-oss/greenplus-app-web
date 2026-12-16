import { queryOptions } from '@tanstack/react-query';

import { listApps } from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';

import { catalogueAppsSchema } from '../schemas/app';
import type { CatalogueApp } from '../types';

/** Every console catalogue query starts with this key, so one invalidation refreshes them all. */
export const catalogueQueryKey = ['console', 'catalogue'] as const;

/** The whole catalogue, parsed at the boundary. It is short, so it is not paged. */
export function catalogueAppsQueryOptions() {
  return queryOptions({
    queryKey: [...catalogueQueryKey, 'apps'],
    queryFn: async ({ signal }): Promise<CatalogueApp[]> =>
      catalogueAppsSchema.parse(await listApps(undefined, signal)),
  });
}
