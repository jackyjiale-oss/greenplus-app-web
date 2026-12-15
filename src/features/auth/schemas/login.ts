import { z } from 'zod';

import { i18n } from '@/core/i18n';

/** The email and password step of the sign-in. */
export const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });
export type LoginValues = z.infer<typeof loginSchema>;

/**
 * The MFA step: an authenticator `code` (6 digits) or a `recoveryCode` (trimmed, required), as chosen by
 * `mode`. "Remember this device" goes with either.
 */
export const mfaSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('code'),
    value: z.string().regex(/^\d{6}$/, { error: () => i18n.t('auth:mfa.invalidCode') }),
    rememberDevice: z.boolean(),
  }),
  z.object({
    mode: z.literal('recoveryCode'),
    value: z.string().trim().min(1),
    rememberDevice: z.boolean(),
  }),
]);
export type MfaFormValues = z.input<typeof mfaSchema>;
export type MfaFormOutput = z.output<typeof mfaSchema>;
