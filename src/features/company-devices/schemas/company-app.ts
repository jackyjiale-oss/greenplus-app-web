import { z } from 'zod';

/** One module of a subscribed app. The API sends numbers as numbers or digit strings. */
export const companyAppModuleSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
});

/** One app the company subscribes to (`GET /cloud-verify/companies/{companyId}/apps`). */
export const companyAppSchema = z.looseObject({
  id: z.string(),
  appCode: z.string(),
  appName: z.string(),
  databaseCode: z.string(),
  startDate: z.string(),
  expiryDate: z.string().nullable(),
  seatsUsed: z.coerce.number(),
  /** `null` means unlimited seats. */
  maxUsers: z.coerce.number().nullable(),
  status: z.enum(['Active', 'Disabled']),
  statusReason: z.string().nullable(),
  modules: z.array(companyAppModuleSchema),
});

export const companyAppsSchema = z.array(companyAppSchema);
