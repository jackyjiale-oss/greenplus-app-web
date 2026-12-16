import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import {
  addCompanyMember,
  listCompanyMembers,
} from '@/api/generated/endpoints/company-administration/company-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { companyMemberSchema } from '../schemas/company-member';
import type { CompanyMember, MemberStatus, MemberType } from '../types';

const membersSchema = z.array(companyMemberSchema);

export const membersQueryKey = (companyId: string) => ['company', companyId, 'members'] as const;

export type MembersParams = CursorParams & { memberType?: MemberType; status?: MemberStatus };

export interface NewMember {
  email: string;
  displayName: string;
  employeeCode: string | null;
  memberType: MemberType;
}

/** One page of the company's members; the items are parsed at the boundary. */
export function membersQueryOptions(companyId: string, params: MembersParams) {
  return queryOptions({
    queryKey: [...membersQueryKey(companyId), 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<CompanyMember>> => {
      const raw = await listCompanyMembers(companyId, params, undefined, signal);
      return toCursorPage({ ...raw, items: membersSchema.parse(raw.items) });
    },
    // Keep the previous page on screen only within one company: a switch must not show the old rows.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === companyId ? previous : undefined,
  });
}

/**
 * Adds a member (a company admin may add app users only; the API refuses the rest). Refreshes every
 * member list. Errors are the dialog's to show, so the global toast stays quiet.
 */
export function useAddMember(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (member: NewMember) => addCompanyMember(companyId, member),
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: membersQueryKey(companyId) }),
  });
}
