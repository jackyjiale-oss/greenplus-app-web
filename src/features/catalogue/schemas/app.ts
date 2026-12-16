import { z } from 'zod';

import { i18n } from '@/core/i18n';

/** One module of a catalogue app. The API sends numbers as numbers or digit strings. */
export const catalogueModuleSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
});

/** One app of the catalogue (`GET /admin/cloud-verify/apps`). */
export const catalogueAppSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
  minAppVersion: z.string().nullable(),
  latestAppVersion: z.string().nullable(),
  modules: z.array(catalogueModuleSchema),
});

export const catalogueAppsSchema = z.array(catalogueAppSchema);

/** An app's or module's code as the API accepts it: lower-case letters, digits and hyphens. */
export const CODE_PATTERN = /^[a-z0-9-]+$/;
/** A whole number, typed in a text box and converted when sent. */
const WHOLE_NUMBER = /^-?\d+$/;

const codeField = z
  .string()
  .trim()
  .min(1)
  .regex(CODE_PATTERN, { error: () => i18n.t('catalogue:validation.code') });
const nameField = z.string().trim().min(1);
const sortOrderField = z
  .string()
  .trim()
  .regex(WHOLE_NUMBER, { error: () => i18n.t('catalogue:validation.sortOrder') });

export const createAppFormSchema = z.object({
  code: codeField,
  name: nameField,
  description: z.string().trim(),
  sortOrder: sortOrderField,
});
export type CreateAppValues = z.infer<typeof createAppFormSchema>;

export const updateAppFormSchema = z.object({
  name: nameField,
  description: z.string().trim(),
  sortOrder: sortOrderField,
  isActive: z.boolean(),
  minAppVersion: z.string().trim(),
  latestAppVersion: z.string().trim(),
});
export type UpdateAppValues = z.infer<typeof updateAppFormSchema>;

export const addModuleFormSchema = z.object({
  code: codeField,
  name: nameField,
  sortOrder: sortOrderField,
});
export type AddModuleValues = z.infer<typeof addModuleFormSchema>;

export const updateModuleFormSchema = z.object({
  name: nameField,
  sortOrder: sortOrderField,
  isActive: z.boolean(),
});
export type UpdateModuleValues = z.infer<typeof updateModuleFormSchema>;
