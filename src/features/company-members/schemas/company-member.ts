import { z } from 'zod';

export const MEMBER_TYPES = ['CompanyAdmin', 'AppUser'] as const;
export const memberTypeSchema = z.enum(MEMBER_TYPES);

export const MEMBER_STATUSES = ['Active', 'Disabled'] as const;
export const memberStatusSchema = z.enum(MEMBER_STATUSES);

/** One row of `GET /cloud-verify/companies/{companyId}/members`. */
export const companyMemberSchema = z.looseObject({
  id: z.string(),
  userId: z.string(),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  memberType: memberTypeSchema,
  status: memberStatusSchema,
  employeeCode: z.string().nullable(),
  createdAt: z.string(),
});

/** One module of a granted app. */
const grantedModuleSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
});

/** One app a member holds (`apps` of `GET .../members/{memberId}`). */
export const memberGrantSchema = z.looseObject({
  companyAppId: z.string(),
  appCode: z.string(),
  expiryDate: z.string().nullable(),
  grantedAt: z.string(),
  modules: z.array(grantedModuleSchema),
});

/** `GET /cloud-verify/companies/{companyId}/members/{memberId}`. */
export const companyMemberDetailSchema = companyMemberSchema.extend({
  statusChangedAt: z.string().nullable(),
  statusReason: z.string().nullable(),
  apps: z.array(memberGrantSchema),
});

export const ADD_MEMBER_LIMITS = { displayName: 100, employeeCode: 50 } as const;

/** The add-member form. The type is chosen only by someone who may add a company admin. */
export const addMemberFormSchema = z.object({
  email: z.string().trim().min(1).pipe(z.email()),
  displayName: z.string().trim().min(1).max(ADD_MEMBER_LIMITS.displayName),
  employeeCode: z.string().trim().max(ADD_MEMBER_LIMITS.employeeCode),
  memberType: memberTypeSchema,
});
export type AddMemberFormValues = z.infer<typeof addMemberFormSchema>;
