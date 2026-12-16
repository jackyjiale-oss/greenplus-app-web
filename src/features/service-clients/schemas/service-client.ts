import { z } from 'zod';

/** One service client (`GET /admin/cloud-verify/service-clients`). The API never sends a secret. */
export const serviceClientSchema = z.looseObject({
  id: z.string(),
  clientId: z.string(),
  name: z.string(),
  isActive: z.boolean(),
  secretRotatedAt: z.string(),
});

export const serviceClientsSchema = z.array(serviceClientSchema);

/** The add form: the secret is not a field, the API makes it. */
export const createServiceClientFormSchema = z.object({
  clientId: z.string().trim().min(1),
  name: z.string().trim().min(1),
});
export type CreateServiceClientValues = z.infer<typeof createServiceClientFormSchema>;
