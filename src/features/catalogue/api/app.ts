import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createApp,
  updateApp,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import { etagOf, http, withIfMatch } from '@/core/api';

import { catalogueAppSchema, type CreateAppValues, type UpdateAppValues } from '../schemas/app';
import type { CatalogueApp } from '../types';
import { catalogueQueryKey } from './apps';

/** An app with the ETag it was read under, which the next update sends back as `If-Match`. */
export interface AppWithEtag {
  data: CatalogueApp;
  etag: string | undefined;
}

/**
 * Reads one app through `http` rather than the generated client: an update needs the ETag from the
 * headers (docs/data-fetching.md, "Reads that need an ETag").
 */
export function catalogueAppQueryOptions(appId: string) {
  return queryOptions({
    queryKey: [...catalogueQueryKey, 'app', appId],
    queryFn: async ({ signal }): Promise<AppWithEtag> => {
      const response = await http.get(`/admin/cloud-verify/apps/${encodeURIComponent(appId)}`, {
        signal,
      });
      return { data: catalogueAppSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

/** Creates an app and refreshes the catalogue. The dialog shows the errors (reserved or taken code). */
export function useCreateApp() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ code, name, description, sortOrder }: CreateAppValues) =>
      createApp({ code, name, description: description || null, sortOrder: Number(sortOrder) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogueQueryKey }),
  });
}

export interface UpdateAppVariables {
  values: UpdateAppValues;
  etag: string | undefined;
}

/** Saves the app conditionally on `etag`. The dialog shows the errors (400, 412), so it is silent. */
export function useUpdateApp(appId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, etag }: UpdateAppVariables) =>
      updateApp(
        appId,
        {
          name: values.name,
          description: values.description || null,
          sortOrder: Number(values.sortOrder),
          isActive: values.isActive,
          minAppVersion: values.minAppVersion || null,
          latestAppVersion: values.latestAppVersion || null,
        },
        etag ? withIfMatch(etag) : undefined,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogueQueryKey }),
  });
}
