import { z } from 'zod';

import { i18n } from '@/core/i18n';

/** What the profile tab reads from `GET /auth/me` (only the fields it shows or edits). */
export const profileSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  locale: z.string(),
  timeZone: z.string(),
});
export type Profile = z.infer<typeof profileSchema>;

/** The profile form. The locale is checked against `SUPPORTED_LOCALES` by the select that offers it. */
export const profileFormSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  locale: z.string().min(1),
  timeZone: z.string().min(1),
});
export type ProfileFormValues = z.infer<typeof profileFormSchema>;

/** The change-password form: the current password, then a new one (8 characters at least) typed twice. */
export const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(1),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    error: () => i18n.t('account:password.mismatch'),
  });
export type PasswordFormValues = z.infer<typeof passwordFormSchema>;
