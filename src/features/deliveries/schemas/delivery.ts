import { z } from 'zod';

import { DELIVERY_STATUSES } from '../constants';

export const deliveryStatusSchema = z.enum(DELIVERY_STATUSES);

/** One row of `GET /admin/notifications/deliveries`. `destination` is masked by the API, null for in-app. */
export const deliverySchema = z.looseObject({
  id: z.string(),
  notificationId: z.string(),
  typeCode: z.string(),
  recipientUserId: z.string(),
  channel: z.string(),
  destination: z.string().nullable(),
  status: z.string(),
  attemptCount: z.coerce.number(),
  nextAttemptAt: z.string().nullable(),
  lastError: z.string().nullable(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
  deadLetteredAt: z.string().nullable(),
});
