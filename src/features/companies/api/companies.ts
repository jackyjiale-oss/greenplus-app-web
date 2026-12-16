import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import {
  createCompany,
  listCompanies,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { companyListItemSchema, type CreateCompanyValues } from '../schemas/company';
import type { CompanyListItem, CompanyStatus } from '../types';

const companiesSchema = z.array(companyListItemSchema);

/** Every console company query starts with this key, so one invalidation refreshes them all. */
export const companiesQueryKey = ['console', 'companies'] as const;

export type CompaniesParams = CursorParams & { status?: CompanyStatus; search?: string };

/** One page of companies; the items are parsed at the boundary. */
export function companiesQueryOptions(params: CompaniesParams) {
  return queryOptions({
    queryKey: [...companiesQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<CompanyListItem>> => {
      const raw = await listCompanies(params, undefined, signal);
      return toCursorPage({ ...raw, items: companiesSchema.parse(raw.items) });
    },
    // Keep the previous page on screen while the next one loads (paging, searching).
    placeholderData: (previous) => previous,
  });
}

export interface CreateCompanyVariables {
  values: CreateCompanyValues;
  /** Made once when the dialog opens and kept across retries, so a retry cannot create twice. */
  idempotencyKey: string;
}

/**
 * Creates a company and refreshes the lists. The empty optional fields go as null. Errors are the
 * dialog's to show, so the global toast stays quiet.
 */
export function useCreateCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ values, idempotencyKey }: CreateCompanyVariables) =>
      createCompany(
        {
          code: values.code,
          name: values.name,
          registrationNumber: values.registrationNumber || null,
          email: values.email || null,
          phoneNumber: values.phoneNumber || null,
          address: values.address || null,
        },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      ),
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companiesQueryKey }),
  });
}
