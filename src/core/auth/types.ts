import type { HttpAuthAdapter } from '@/core/api';
import type { SessionUser } from '@/stores/session-store';

export interface LoginCredentials {
  email: string;
  password: string;
}

/** The second factors the API offers in an MFA challenge. Methods the app does not know are dropped. */
export type MfaMethod = 'totp' | 'recovery_code';

/** What a password sign-in leads to: a session, or an MFA challenge to answer with `verifyMfa`. */
export type LoginOutcome =
  | { kind: 'signed-in'; user: SessionUser }
  | { kind: 'mfa'; challengeToken: string; methods: readonly MfaMethod[] };

/** The answer to an MFA challenge: an authenticator `code` or a `recoveryCode`. */
export interface MfaInput {
  challengeToken: string;
  code?: string;
  recoveryCode?: string;
  /** Skip MFA on this browser next time (the API issues a trusted-device token). */
  rememberDevice?: boolean;
}

/** Proof of identity for a sensitive action: the password, an authenticator code or a recovery code. */
export type StepUpInput = { password: string } | { code: string } | { recoveryCode: string };

/**
 * How the app authenticates (spec §7.2). Switching means writing a new implementation and changing
 * the single export in strategy.ts. Nothing else changes.
 */
export interface AuthStrategy {
  /**
   * Signs in with a password. Resolves with the user, or with an MFA challenge (no session yet).
   * Rejects with an AppError (401 `auth.invalid_credentials` = wrong credentials).
   */
  login: (credentials: LoginCredentials) => Promise<LoginOutcome>;
  /** Answers an MFA challenge and returns the signed-in user. */
  verifyMfa: (input: MfaInput) => Promise<SessionUser>;
  /** Re-proves the user's identity for a sensitive action; the session gains a fresh step-up. */
  stepUp: (input: StepUpInput) => Promise<void>;
  /** Ends the session on the server. Forgets it locally even when that request fails. */
  logout: () => Promise<void>;
  /**
   * The current user, or null when nobody is signed in (or the session can no longer be renewed).
   * Rejects on a transient failure (offline, 5xx), which says nothing about the session.
   */
  fetchCurrentUser: () => Promise<SessionUser | null>;
  /** Renews the session after a 401 (called by the HTTP layer, once for concurrent requests). */
  refresh: () => Promise<void>;
  /** Adds credentials to every API request. */
  prepareRequest: HttpAuthAdapter['prepareRequest'];
}
