import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  disableCompany,
  enableCompany,
  setCompanyServer,
  updateCompany,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import { etagOf, http, withIfMatch } from '@/core/api';

import {
  companyDetailSchema,
  type ConnectionStringValues,
  type UpdateCompanyValues,
} from '../schemas/company';
import type { CompanyDetail } from '../types';
import { companiesQueryKey } from './companies';

/** A company with the ETag it was read under, which the next update sends back as `If-Match`. */
export interface CompanyWithEtag {
  data: CompanyDetail;
  etag: string | undefined;
}

/**
 * Reads the company through `http` rather than the generated client: the generated mutator returns only
 * the body, and an update needs the ETag from the headers (docs/data-fetching.md, "Reads that need an
 * ETag"). No `placeholderData`: another company must never show while this one loads.
 */
export function companyQueryOptions(companyId: string) {
  return queryOptions({
    queryKey: [...companiesQueryKey, 'detail', companyId],
    queryFn: async ({ signal }): Promise<CompanyWithEtag> => {
      const response = await http.get(
        `/admin/cloud-verify/companies/${encodeURIComponent(companyId)}`,
        { signal },
      );
      return { data: companyDetailSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

export interface UpdateCompanyVariables {
  values: UpdateCompanyValues;
  etag: string | undefined;
}

/** Saves the company conditionally on `etag`. The dialog shows the errors (400, 409, 412), so it is silent. */
export function useUpdateCompany(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, etag }: UpdateCompanyVariables) =>
      updateCompany(
        companyId,
        {
          name: values.name,
          registrationNumber: values.registrationNumber || null,
          email: values.email || null,
          phoneNumber: values.phoneNumber || null,
          address: values.address || null,
        },
        etag ? withIfMatch(etag) : undefined,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companiesQueryKey }),
  });
}

/** Disable (with a reason, shown by the reason dialog) and enable. */
export function useCompanyStatus(companyId: string) {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: companiesQueryKey });

  const disable = useMutation({
    mutationFn: (reason: string) => disableCompany(companyId, { reason }),
    meta: { silent: true },
    onSettled,
  });
  const enable = useMutation({
    mutationFn: () => enableCompany(companyId),
    onSettled,
  });

  return {
    disable: (reason: string) => disable.mutateAsync(reason),
    enable: () => enable.mutateAsync(),
    isPending: enable.isPending,
  };
}

/**
 * Sets or replaces the server login. The connection string is a secret the API never returns: the mutation
 * is not kept after it settles (`gcTime: 0`), and the dialog calls `reset()` so the variables are dropped.
 */
export function useSetCompanyServer(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    gcTime: 0,
    mutationFn: ({ connectionString }: ConnectionStringValues) =>
      setCompanyServer(companyId, { connectionString }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companiesQueryKey }),
  });
}
