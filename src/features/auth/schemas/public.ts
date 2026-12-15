import { z } from 'zod';

import { i18n } from '@/core/i18n';

/** The forgot-password form. */
export const forgotPasswordSchema = z.object({ email: z.email() });
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

/** The reset form: a new password (8 characters at least) typed twice. */
export const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(1),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    error: () => i18n.t('auth:public.reset.mismatch'),
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
