import type { z } from 'zod';

import type { serviceClientSchema } from '../schemas/service-client';

export type ServiceClient = z.infer<typeof serviceClientSchema>;

/** What create and rotate answer, once: the secret is on screen only while its dialog is open. */
export interface ServiceClientSecret {
  id: string;
  clientId: string;
  secret: string;
}
