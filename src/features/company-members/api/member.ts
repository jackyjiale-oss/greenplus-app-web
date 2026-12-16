import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  disableCompanyMember,
  enableCompanyMember,
  getCompanyMember,
  grantMemberApp,
  revokeMemberApp,
} from '@/api/generated/endpoints/company-administration/company-administration';
import { companyAppsQueryKey } from '@/features/company-devices';

import { companyMemberDetailSchema } from '../schemas/company-member';
import type { CompanyMemberDetail } from '../types';
import { membersQueryKey } from './members';

/**
 * One member with their app grants. There is no `placeholderData`: another member (or the same id in
 * another company) must never show while this one loads.
 */
export function memberQueryOptions(companyId: string, memberId: string) {
  return queryOptions({
    queryKey: [...membersQueryKey(companyId), 'detail', memberId],
    queryFn: async ({ signal }): Promise<CompanyMemberDetail> =>
      companyMemberDetailSchema.parse(
        await getCompanyMember(companyId, memberId, undefined, signal),
      ),
  });
}

/** Disable (with a reason) and enable. Disable errors are the reason dialog's to show. */
export function useMemberStatus(companyId: string, memberId: string) {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: membersQueryKey(companyId) });

  const disable = useMutation({
    mutationFn: (reason: string) => disableCompanyMember(companyId, memberId, { reason }),
    meta: { silent: true },
    onSettled,
  });
  const enable = useMutation({
    mutationFn: () => enableCompanyMember(companyId, memberId),
    onSettled,
  });

  return {
    disable: (reason: string) => disable.mutateAsync(reason),
    enable: () => enable.mutateAsync(),
    isPending: enable.isPending,
  };
}

/**
 * Grants (or replaces) and revokes a member's access to an app. Seats change, so the apps list is
 * refreshed too. Grant errors are the dialog's to show, so the global toast stays quiet for them.
 */
export function useGrant(companyId: string, memberId: string) {
  const queryClient = useQueryClient();
  const onSettled = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: membersQueryKey(companyId) }),
      queryClient.invalidateQueries({ queryKey: companyAppsQueryKey(companyId) }),
    ]);
  };

  const grant = useMutation({
    mutationFn: (input: { companyAppId: string; moduleIds: string[]; expiryDate: string | null }) =>
      grantMemberApp(companyId, memberId, input.companyAppId, {
        moduleIds: input.moduleIds,
        expiryDate: input.expiryDate,
      }),
    meta: { silent: true },
    onSettled,
  });
  const revoke = useMutation({
    mutationFn: (companyAppId: string) => revokeMemberApp(companyId, memberId, companyAppId),
    onSettled,
  });

  return {
    grant: (companyAppId: string, moduleIds: string[], expiryDate: string | null) =>
      grant.mutateAsync({ companyAppId, moduleIds, expiryDate }),
    revoke: (companyAppId: string) => revoke.mutateAsync(companyAppId),
    isRevoking: revoke.isPending,
  };
}
