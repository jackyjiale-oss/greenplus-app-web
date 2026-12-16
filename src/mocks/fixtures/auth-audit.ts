import type { AuditLogResponse } from '@/api/generated/model';

import { DEMO_EMAILS, MOCK_USER_IDS } from './users';

export type MockAuthAuditLog = AuditLogResponse;

/** The newest entry; each older one is a minute earlier. */
const NEWEST_MS = Date.UTC(2026, 11, 10, 10, 0, 0);
const COUNT = 30;

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

type Spec = Pick<
  MockAuthAuditLog,
  'eventType' | 'succeeded' | 'userId' | 'failureReason' | 'attemptedIdentifier' | 'details'
>;

const mask = (email: string): string => `${email.charAt(0)}****@${email.split('@')[1] ?? ''}`;
const actor = JSON.stringify({ actorId: MOCK_USER_IDS.superadmin });

/** One cycle of ten, repeated: the mix of events the sign-in log shows. */
const CYCLE: readonly Spec[] = [
  {
    eventType: 'auth.login_succeeded',
    succeeded: true,
    userId: MOCK_USER_IDS.superadmin,
    failureReason: null,
    attemptedIdentifier: null,
    details: null,
  },
  {
    eventType: 'auth.login_failed',
    succeeded: false,
    userId: MOCK_USER_IDS.user,
    failureReason: 'auth.invalid_credentials',
    attemptedIdentifier: mask(DEMO_EMAILS.user),
    details: null,
  },
  {
    eventType: 'auth.mfa_verified',
    succeeded: true,
    userId: MOCK_USER_IDS.superadmin,
    failureReason: null,
    attemptedIdentifier: null,
    details: JSON.stringify({ factor: 'totp' }),
  },
  {
    eventType: 'auth.login_succeeded',
    succeeded: true,
    userId: MOCK_USER_IDS.staff,
    failureReason: null,
    attemptedIdentifier: null,
    details: null,
  },
  {
    eventType: 'auth.logout',
    succeeded: true,
    userId: MOCK_USER_IDS.staff,
    failureReason: null,
    attemptedIdentifier: null,
    details: null,
  },
  {
    eventType: 'auth.login_failed',
    succeeded: false,
    userId: null,
    failureReason: 'auth.invalid_credentials',
    attemptedIdentifier: mask('stranger@example.org'),
    details: null,
  },
  {
    eventType: 'auth.locked_out',
    succeeded: false,
    userId: MOCK_USER_IDS.user,
    failureReason: 'locked',
    attemptedIdentifier: mask(DEMO_EMAILS.user),
    details: null,
  },
  {
    eventType: 'auth.admin_user_locked',
    succeeded: true,
    userId: MOCK_USER_IDS.user,
    failureReason: null,
    attemptedIdentifier: null,
    details: actor,
  },
  {
    eventType: 'auth.login_succeeded',
    succeeded: true,
    userId: MOCK_USER_IDS.companyadmin,
    failureReason: null,
    attemptedIdentifier: null,
    details: null,
  },
  {
    eventType: 'auth.logout',
    succeeded: true,
    userId: MOCK_USER_IDS.companyadmin,
    failureReason: null,
    attemptedIdentifier: null,
    details: null,
  },
];

/** 30 entries over the demo users, newest first. */
export const initialAuthAuditLogs = (): MockAuthAuditLog[] =>
  Array.from({ length: COUNT }).flatMap((_, index) => {
    const spec = CYCLE[index % CYCLE.length];
    if (!spec) return [];
    return [
      {
        id: COUNT - index,
        occurredAt: new Date(NEWEST_MS - index * 60_000).toISOString(),
        ...spec,
        ipAddress: '192.0.2.10',
        userAgent: USER_AGENT,
        sessionId: null,
        traceId: `trace-${String(COUNT - index)}`,
      },
    ];
  });

/** The event types the sign-in log can filter by: the API's `AuthAuditEvents.All`. */
export const AUTH_EVENT_TYPES: readonly string[] = [
  'auth.registered',
  'auth.register_duplicate',
  'auth.email_confirmed',
  'auth.email_confirm_failed',
  'auth.confirmation_resent',
  'auth.login_succeeded',
  'auth.login_failed',
  'auth.locked_out',
  'auth.token_refreshed',
  'auth.refresh_failed',
  'auth.token_reuse_detected',
  'auth.logout',
  'auth.logout_all',
  'auth.session_revoked',
  'auth.password_forgot_requested',
  'auth.password_reset',
  'auth.password_reset_failed',
  'auth.password_changed',
  'auth.password_change_failed',
  'auth.profile_updated',
  'auth.step_up_succeeded',
  'auth.step_up_failed',
  'auth.mfa_challenge_issued',
  'auth.mfa_verified',
  'auth.mfa_failed',
  'auth.mfa_setup_started',
  'auth.mfa_enabled',
  'auth.mfa_disabled',
  'auth.recovery_codes_regenerated',
  'auth.trusted_device_added',
  'auth.trusted_device_revoked',
  'auth.admin_user_created',
  'auth.admin_user_locked',
  'auth.admin_user_unlocked',
  'auth.admin_password_reset_forced',
  'auth.admin_sessions_revoked',
  'auth.admin_roles_assigned',
  'auth.admin_mfa_reset',
  'auth.phone_number_verified',
  'auth.phone_number_removed',
  'auth.phone_sign_in_requested',
  'auth.phone_sign_in_failed',
  'auth.external_login_succeeded',
  'auth.external_login_failed',
  'auth.external_linked',
  'auth.external_unlinked',
  'auth.external_registered',
  'auth.role_created',
  'auth.role_updated',
  'auth.role_deleted',
  'auth.role_permissions_changed',
];
