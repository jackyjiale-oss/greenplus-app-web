import type { z } from 'zod';

import type { deliverySchema, deliveryStatusSchema } from '../schemas/delivery';

export type Delivery = z.infer<typeof deliverySchema>;
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;
