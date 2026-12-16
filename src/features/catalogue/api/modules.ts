import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  addAppModule,
  updateAppModule,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import { etagOf, http, withIfMatch } from '@/core/api';

import {
  type AddModuleValues,
  catalogueModuleSchema,
  type UpdateModuleValues,
} from '../schemas/app';
import type { CatalogueModule } from '../types';
import { catalogueQueryKey } from './apps';

/** A module with the ETag it was read under. */
export interface ModuleWithEtag {
  data: CatalogueModule;
  etag: string | undefined;
}

/** One module with its ETag, read when its edit dialog opens. */
export function catalogueModuleQueryOptions(appId: string, moduleId: string) {
  return queryOptions({
    queryKey: [...catalogueQueryKey, 'app', appId, 'module', moduleId],
    queryFn: async ({ signal }): Promise<ModuleWithEtag> => {
      const response = await http.get(
        `/admin/cloud-verify/apps/${encodeURIComponent(appId)}/modules/${encodeURIComponent(moduleId)}`,
        { signal },
      );
      return { data: catalogueModuleSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

/** Adds a module. The dialog shows the errors (409 code taken), so it is silent. */
export function useAddModule(appId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ code, name, sortOrder }: AddModuleValues) =>
      addAppModule(appId, { code, name, sortOrder: Number(sortOrder) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogueQueryKey }),
  });
}

export interface UpdateModuleVariables {
  values: UpdateModuleValues;
  etag: string | undefined;
}

/** Saves a module conditionally on `etag`. */
export function useUpdateModule(appId: string, moduleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, etag }: UpdateModuleVariables) =>
      updateAppModule(
        appId,
        moduleId,
        { name: values.name, sortOrder: Number(values.sortOrder), isActive: values.isActive },
        etag ? withIfMatch(etag) : undefined,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogueQueryKey }),
  });
}
