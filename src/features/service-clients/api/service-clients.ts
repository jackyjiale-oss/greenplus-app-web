import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createServiceClient,
  disableServiceClient,
  enableServiceClient,
  listServiceClients,
  rotateServiceClientSecret,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';

import { type CreateServiceClientValues, serviceClientsSchema } from '../schemas/service-client';
import type { ServiceClient, ServiceClientSecret } from '../types';

export const serviceClientsQueryKey = ['console', 'service-clients'] as const;

/** Every service client. It is short, so it is not paged. */
export function serviceClientsQueryOptions() {
  return queryOptions({
    queryKey: serviceClientsQueryKey,
    queryFn: async ({ signal }): Promise<ServiceClient[]> =>
      serviceClientsSchema.parse(await listServiceClients(undefined, signal)),
  });
}

/**
 * Create and rotate answer a secret once. `gcTime: 0` drops the mutation (and its `data`) from the
 * cache as soon as nothing observes it, and the caller calls `reset()` when the reveal is closed.
 * The dialog shows the errors, so both are silent.
 */
const ONE_TIME_SECRET = { gcTime: 0, meta: { silent: true } } as const;

/** Adds a client. The secret is in the result only until the caller calls `reset()`. */
export function useCreateServiceClient() {
  const queryClient = useQueryClient();
  return useMutation({
    ...ONE_TIME_SECRET,
    mutationFn: async ({
      clientId,
      name,
    }: CreateServiceClientValues): Promise<ServiceClientSecret> => {
      const { id, clientId: createdId, secret } = await createServiceClient({ clientId, name });
      return { id, clientId: createdId, secret };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: serviceClientsQueryKey }),
  });
}

/** A new secret for one client; the old one stops working at once. */
export function useRotateSecret(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...ONE_TIME_SECRET,
    mutationFn: async (): Promise<ServiceClientSecret> => {
      const { id: rotatedId, clientId, secret } = await rotateServiceClientSecret(id);
      return { id: rotatedId, clientId, secret };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: serviceClientsQueryKey }),
  });
}

/** Switch a client off or on. A refusal shows through the shared mutation toast. */
export function useServiceClientStatus(id: string) {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: serviceClientsQueryKey });
  const disable = useMutation({ mutationFn: () => disableServiceClient(id), onSettled });
  const enable = useMutation({ mutationFn: () => enableServiceClient(id), onSettled });
  return {
    disable: () => disable.mutateAsync(),
    enable: () => enable.mutateAsync(),
    isPending: disable.isPending || enable.isPending,
  };
}
