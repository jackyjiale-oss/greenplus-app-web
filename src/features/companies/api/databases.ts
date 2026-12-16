import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  addCompanyDatabase,
  updateCompanyDatabase,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import { etagOf, http, withIfMatch } from '@/core/api';

import {
  type AddDatabaseValues,
  companyDatabaseSchema,
  type EditDatabaseValues,
} from '../schemas/company';
import type { CompanyDatabase } from '../types';
import { companiesQueryKey } from './companies';

/** A database with the ETag it was read under. */
export interface DatabaseWithEtag {
  data: CompanyDatabase;
  etag: string | undefined;
}

/** One database with its ETag, read when its edit dialog opens. */
export function databaseQueryOptions(companyId: string, databaseId: string) {
  return queryOptions({
    queryKey: [...companiesQueryKey, 'detail', companyId, 'database', databaseId],
    queryFn: async ({ signal }): Promise<DatabaseWithEtag> => {
      const response = await http.get(
        `/admin/cloud-verify/companies/${encodeURIComponent(companyId)}/databases/${encodeURIComponent(databaseId)}`,
        { signal },
      );
      return { data: companyDatabaseSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

export interface AddDatabaseVariables {
  values: AddDatabaseValues;
  /** Made once when the dialog opens; kept across retries with an unknown outcome. */
  idempotencyKey: string;
}

/** Adds a database. The dialog shows the errors (409 code or name taken), so it is silent. */
export function useAddDatabase(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, idempotencyKey }: AddDatabaseVariables) =>
      addCompanyDatabase(companyId, values, { headers: { 'Idempotency-Key': idempotencyKey } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companiesQueryKey }),
  });
}

export interface UpdateDatabaseVariables {
  values: EditDatabaseValues;
  etag: string | undefined;
}

/** Saves a database conditionally on `etag`. */
export function useUpdateDatabase(companyId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, etag }: UpdateDatabaseVariables) =>
      updateCompanyDatabase(companyId, databaseId, values, etag ? withIfMatch(etag) : undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companiesQueryKey }),
  });
}
