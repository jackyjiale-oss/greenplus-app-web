import { z } from 'zod';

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
