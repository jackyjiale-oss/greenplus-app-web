import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  assignUserRoles,
  forceUserPasswordReset,
  lockUser,
  resetUserMfa,
  revokeUserSessions,
  unlockUser,
} from '@/api/generated/endpoints/auth-administration/auth-administration';
import { etagOf, http, withIfMatch } from '@/core/api';
import { useAuth } from '@/core/auth';

import { userDetailSchema } from '../schemas/user';
import type { UserDetail } from '../types';
import { usersQueryKey } from './users';

/** A user with the ETag it was read under, which a role change sends back as `If-Match`. */
export interface UserWithEtag {
  data: UserDetail;
  etag: string | undefined;
}

/**
 * Reads the user through `http` rather than the generated client, which drops the headers: a role change
 * needs the ETag (docs/data-fetching.md, "Reads that need an ETag"). No `placeholderData`, so another
 * user never shows while this one loads.
 */
export function userQueryOptions(userId: string) {
  return queryOptions({
    queryKey: [...usersQueryKey, 'detail', userId],
    queryFn: async ({ signal }): Promise<UserWithEtag> => {
      const response = await http.get(`/admin/auth/users/${encodeURIComponent(userId)}`, {
        signal,
      });
      return { data: userDetailSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

/**
 * Lock, unlock, force a password reset, sign out everywhere and reset two-step verification. Each refreshes
 * every user query. A refusal shows through the shared mutation toast, which carries the API's message.
 */
export function useUserAction(userId: string) {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: usersQueryKey });
  const lock = useMutation({ mutationFn: () => lockUser(userId), onSettled });
  const unlock = useMutation({ mutationFn: () => unlockUser(userId), onSettled });
  const forcePasswordReset = useMutation({
    mutationFn: () => forceUserPasswordReset(userId),
    onSettled,
  });
  const revokeSessions = useMutation({ mutationFn: () => revokeUserSessions(userId), onSettled });
  const resetMfa = useMutation({ mutationFn: () => resetUserMfa(userId), onSettled });

  return {
    lock: () => lock.mutateAsync(),
    unlock: () => unlock.mutateAsync(),
    forcePasswordReset: () => forcePasswordReset.mutateAsync(),
    revokeSessions: () => revokeSessions.mutateAsync(),
    resetMfa: () => resetMfa.mutateAsync(),
    isPending:
      lock.isPending ||
      unlock.isPending ||
      forcePasswordReset.isPending ||
      revokeSessions.isPending ||
      resetMfa.isPending,
  };
}

export interface AssignRolesVariables {
  roleIds: string[];
  etag: string | undefined;
}

/** Replaces the user's roles, conditionally on `etag`. The dialog shows the errors, so it is silent. */
export function useAssignRoles(userId: string) {
  const queryClient = useQueryClient();
  const { user: me, refreshUser } = useAuth();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ roleIds, etag }: AssignRolesVariables) =>
      assignUserRoles(userId, { roleIds }, etag ? withIfMatch(etag) : undefined),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: usersQueryKey });
      // Roles given to or taken from yourself change what you may do: read your permissions again.
      if (me?.id === userId) await refreshUser();
    },
  });
}
