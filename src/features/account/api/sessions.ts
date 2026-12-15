import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  listSessions,
  listTrustedDevices,
  logoutAll,
  revokeSession,
  revokeTrustedDevice,
} from '@/api/generated/endpoints/auth/auth';
import { toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

/** Cache keys of the two lists. `params` (stable, from `useCursorPagination`) completes the key. */
export const sessionsQueryKey = ['account', 'sessions'] as const;
export const trustedDevicesQueryKey = ['account', 'trusted-devices'] as const;

export function sessionsQueryOptions(params: CursorParams) {
  return queryOptions({
    queryKey: [...sessionsQueryKey, params],
    queryFn: async ({ signal }) => toCursorPage(await listSessions(params, undefined, signal)),
    placeholderData: keepPreviousData,
  });
}

export function trustedDevicesQueryOptions(params: CursorParams) {
  return queryOptions({
    queryKey: [...trustedDevicesQueryKey, params],
    queryFn: async ({ signal }) =>
      toCursorPage(await listTrustedDevices(params, undefined, signal)),
    placeholderData: keepPreviousData,
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => revokeSession(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsQueryKey }),
  });
}

/** Ends every session of the user, this one included. The caller then signs out locally. */
export function useLogoutAll() {
  return useMutation({ mutationFn: () => logoutAll() });
}

export function useRevokeTrustedDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => revokeTrustedDevice(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: trustedDevicesQueryKey }),
  });
}
