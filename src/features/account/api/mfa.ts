import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  confirmTotp,
  getMfaMethods,
  regenerateRecoveryCodes,
  removeMfaMethod,
  setUpTotp,
} from '@/api/generated/endpoints/auth/auth';

/** The cache key of the signed-in user's MFA methods. Only the list is cached, never a secret. */
export const mfaQueryKey = ['account', 'mfa'] as const;

export function mfaMethodsQueryOptions() {
  return queryOptions({
    queryKey: mfaQueryKey,
    queryFn: ({ signal }) => getMfaMethods(undefined, signal),
  });
}

/** Refreshes the list after any change to the methods or the recovery codes. */
function useInvalidateMfa() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: mfaQueryKey });
}

/**
 * Starts an authenticator setup. The answer holds the secret and the otpauth URI: `gcTime: 0` keeps it out
 * of the MutationCache, and the caller holds it in component state only.
 */
export function useSetUpTotp() {
  const invalidate = useInvalidateMfa();
  return useMutation({
    gcTime: 0,
    mutationFn: () => setUpTotp(),
    // The unconfirmed method now exists on the server, so the list shows it.
    onSettled: invalidate,
  });
}

/** Confirms the setup with a code. The component shows a wrong code, so the shared toast is off. */
export function useConfirmTotp() {
  const invalidate = useInvalidateMfa();
  return useMutation({
    meta: { silent: true },
    gcTime: 0, // the answer holds the recovery codes
    mutationFn: (code: string) => confirmTotp({ code }),
    onSuccess: invalidate,
  });
}

export function useRemoveMfaMethod() {
  const invalidate = useInvalidateMfa();
  return useMutation({
    mutationFn: (id: string) => removeMfaMethod(id),
    onSuccess: invalidate,
  });
}

export function useRegenerateRecoveryCodes() {
  const invalidate = useInvalidateMfa();
  return useMutation({
    gcTime: 0, // the answer holds the recovery codes
    mutationFn: () => regenerateRecoveryCodes(),
    onSuccess: invalidate,
  });
}
