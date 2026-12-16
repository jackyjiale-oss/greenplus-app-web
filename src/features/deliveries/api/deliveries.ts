import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import {
  listDeliveries,
  retryDelivery,
} from '@/api/generated/endpoints/notifications-administration/notifications-administration';
import type { DeliveryStatus, NotificationChannel } from '@/api/generated/model';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { deliverySchema } from '../schemas/delivery';
import type { Delivery } from '../types';

const deliveriesSchema = z.array(deliverySchema);

export const deliveriesQueryKey = ['console', 'deliveries'] as const;

export interface DeliveryFilters {
  status?: DeliveryStatus;
  channel?: NotificationChannel;
  typeCode?: string;
  recipientUserId?: string;
}

/** One page of notification deliveries. */
export function deliveriesQueryOptions(params: CursorParams & DeliveryFilters) {
  return queryOptions({
    queryKey: [...deliveriesQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<Delivery>> => {
      const raw = await listDeliveries(params, undefined, signal);
      return toCursorPage({ ...raw, items: deliveriesSchema.parse(raw.items) });
    },
    placeholderData: (previous) => previous,
  });
}

/**
 * Puts a dead-lettered delivery back in the queue. The lists refetch after it, win or lose; a refusal
 * (409: not retryable, or expired) uses the global error toast, which shows the API's message.
 */
export function useRetryDelivery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => retryDelivery(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: deliveriesQueryKey }),
  });
}
