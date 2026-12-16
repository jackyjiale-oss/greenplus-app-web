import { z } from 'zod';

import { i18n } from '@/core/i18n';

export const COMPANY_STATUSES = ['Active', 'Disabled'] as const;
export const companyStatusSchema = z.enum(COMPANY_STATUSES);

/** One row of `GET /admin/cloud-verify/companies`. */
export const companyListItemSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  status: companyStatusSchema,
  createdAt: z.string(),
});

/** What the create form asks for. The code is trimmed here; the API saves it in capitals. */
export const createCompanyFormSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  registrationNumber: z.string().trim(),
  email: z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), z.email()])),
  phoneNumber: z.string().trim(),
  address: z.string().trim(),
});
export type CreateCompanyValues = z.infer<typeof createCompanyFormSchema>;

const nullableText = z.string().nullable();

/** One database of a company's server. */
export const companyDatabaseSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  databaseName: z.string(),
  label: z.string(),
  isActive: z.boolean(),
});

/** The server login's metadata. The connection string itself is never returned. */
export const companyServerSchema = z.looseObject({
  serverDisplay: z.string(),
  secretChangedAt: z.string(),
  secretChangedBy: z.string(),
});

/** `GET /admin/cloud-verify/companies/{id}`. */
export const companyDetailSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  registrationNumber: nullableText,
  email: nullableText,
  phoneNumber: nullableText,
  address: nullableText,
  status: companyStatusSchema,
  statusChangedAt: nullableText,
  statusChangedBy: nullableText,
  statusReason: nullableText,
  createdAt: z.string(),
  server: companyServerSchema.nullable(),
  databases: z.array(companyDatabaseSchema),
});

/** What the edit form asks for: the create fields without the code. */
export const updateCompanyFormSchema = createCompanyFormSchema.omit({ code: true });
export type UpdateCompanyValues = z.infer<typeof updateCompanyFormSchema>;

/** The connection string form: one secret, never prefilled. */
export const connectionStringFormSchema = z.object({ connectionString: z.string().trim().min(1) });
export type ConnectionStringValues = z.infer<typeof connectionStringFormSchema>;

/** A database name goes into a connection string, so these characters are refused. */
export const DATABASE_NAME_FORBIDDEN = /[;="'`[\](){}]/;
const databaseName = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !DATABASE_NAME_FORBIDDEN.test(value), {
    error: () => i18n.t('companies:databaseDialog.nameChars'),
  });

export const addDatabaseFormSchema = z.object({
  code: z.string().trim().min(1),
  databaseName,
  label: z.string().trim().min(1),
});
export type AddDatabaseValues = z.infer<typeof addDatabaseFormSchema>;

export const editDatabaseFormSchema = z.object({
  databaseName,
  label: z.string().trim().min(1),
  isActive: z.boolean(),
});
export type EditDatabaseValues = z.infer<typeof editDatabaseFormSchema>;
