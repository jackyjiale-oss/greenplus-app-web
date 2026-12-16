import { z } from 'zod';

import { i18n } from '@/core/i18n';

import { companyStatusSchema } from './company';

/** One module a subscription bought. The API sends numbers as numbers or digit strings. */
export const subscriptionModuleSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
});

/** `GET /admin/cloud-verify/companies/{id}/apps/{companyAppId}`: the full `CompanyAppResponse`. */
export const subscriptionSchema = z.looseObject({
  id: z.string(),
  appId: z.string(),
  appCode: z.string(),
  appName: z.string(),
  databaseId: z.string(),
  databaseCode: z.string(),
  startDate: z.string(),
  expiryDate: z.string().nullable(),
  /** `null` means unlimited seats. */
  maxUsers: z.coerce.number().nullable(),
  seatsUsed: z.coerce.number(),
  status: companyStatusSchema,
  statusReason: z.string().nullable(),
  modules: z.array(subscriptionModuleSchema),
});

/** Dates are `yyyy-MM-dd` text and an empty text means "none"; the API gets numbers and nulls (`toRequest`). */
const fields = {
  databaseId: z.string().min(1),
  startDate: z.string().min(1),
  expiryDate: z.string(),
  maxUsers: z
    .string()
    .trim()
    .refine((value) => value === '' || /^[1-9]\d*$/.test(value), {
      error: () => i18n.t('companies:subscription.maxUsersInvalid'),
    }),
  moduleIds: z
    .array(z.string())
    .min(1, { error: () => i18n.t('companies:subscription.modulesRequired') }),
};

/** The expiry may not be before the start (the API refuses it too). */
const periodIsValid = (value: { startDate: string; expiryDate: string }): boolean =>
  value.expiryDate === '' || value.startDate === '' || value.expiryDate >= value.startDate;
const periodError = {
  path: ['expiryDate'],
  error: () => i18n.t('companies:subscription.expiryBeforeStart'),
};

export const subscribeFormSchema = z
  .object({ appId: z.string().min(1), ...fields })
  .refine(periodIsValid, periodError);
export type SubscribeValues = z.infer<typeof subscribeFormSchema>;

export const editSubscriptionFormSchema = z.object(fields).refine(periodIsValid, periodError);
export type EditSubscriptionValues = z.infer<typeof editSubscriptionFormSchema>;

/** What the API takes for the fields both forms share. */
export function toRequest(values: EditSubscriptionValues) {
  return {
    databaseId: values.databaseId,
    startDate: values.startDate,
    expiryDate: values.expiryDate || null,
    maxUsers: values.maxUsers === '' ? null : Number(values.maxUsers),
    moduleIds: values.moduleIds,
  };
}
