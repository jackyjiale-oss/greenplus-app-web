import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import { setAppRoutes } from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import type { RouteItem } from '@/api/generated/model';
import { etagOf, http, withIfMatch } from '@/core/api';

import { catalogueQueryKey } from './apps';
import { appRoutesResponseSchema } from '../schemas/routes';

/** An app's routes with the ETag they were read under, which the next save sends back as `If-Match`. */
export interface AppRoutesWithEtag {
  data: RouteItem[];
  etag: string | undefined;
}

/**
 * Reads the app's routes through `http` rather than the generated client: a save needs the ETag from the
 * headers (docs/data-fetching.md, "Reads that need an ETag").
 */
export function appRoutesQueryOptions(appId: string) {
  return queryOptions({
    queryKey: [...catalogueQueryKey, 'routes', appId],
    queryFn: async ({ signal }): Promise<AppRoutesWithEtag> => {
      const response = await http.get(
        `/admin/cloud-verify/apps/${encodeURIComponent(appId)}/routes`,
        { signal },
      );
      return {
        data: appRoutesResponseSchema.parse(response.data).routes,
        etag: etagOf(response.headers),
      };
    },
  });
}

export interface SetAppRoutesVariables {
  routes: RouteItem[];
  etag: string | undefined;
}

/**
 * Replaces the app's whole route table, conditionally on `etag`. The tab shows the errors (409, 404, 412),
 * so it is silent. It resolves once the routes are read again, so the next save has the new ETag.
 */
export function useSetAppRoutes(appId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ routes, etag }: SetAppRoutesVariables) =>
      setAppRoutes(appId, { routes }, etag ? withIfMatch(etag) : undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogueQueryKey }),
  });
}
