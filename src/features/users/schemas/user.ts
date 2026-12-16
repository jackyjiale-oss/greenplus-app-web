import { z } from 'zod';

import { SUPPORTED_LOCALES } from '@/config/constants';

export const USER_STATUSES = ['Active', 'Suspended'] as const;
export const userStatusSchema = z.enum(USER_STATUSES);

/** One row of `GET /admin/auth/users`. */
export const userListItemSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  status: userStatusSchema,
  emailConfirmed: z.boolean(),
  isLockedOut: z.boolean(),
  createdAt: z.string(),
  lastLoginAt: z.string().nullable(),
});

/** What the invite form asks for. The roles are an optional extra, offered only to who may assign them. */
export const createUserFormSchema = z.object({
  email: z.string().trim().min(1).pipe(z.email()),
  displayName: z.string().trim().min(1).max(100),
  locale: z.enum(SUPPORTED_LOCALES),
  roleIds: z.array(z.string()),
});
export type CreateUserValues = z.infer<typeof createUserFormSchema>;

/** `GET /admin/auth/users/{id}`: the whole account. */
export const userDetailSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  emailConfirmed: z.boolean(),
  displayName: z.string(),
  locale: z.string(),
  timeZone: z.string(),
  status: userStatusSchema,
  hasPassword: z.boolean(),
  isLockedOut: z.boolean(),
  lockoutEnd: z.string().nullable(),
  lastLoginAt: z.string().nullable(),
  passwordChangedAt: z.string().nullable(),
  createdAt: z.string(),
  mfaEnabled: z.boolean(),
  roles: z.array(z.looseObject({ id: z.string(), name: z.string() })),
});
