import { z } from 'zod';

import { type Permission, PERMISSIONS } from '@/config/permissions';
import { AppError, http, isAppError } from '@/core/api';
import type { SessionUser } from '@/stores/session-store';

import {
  clearTokens,
  getAccessToken,
  getAccessTokenVersion,
  getRefreshToken,
  getTrustedDeviceToken,
  saveRefreshedTokens,
  saveTokens,
  saveTrustedDeviceToken,
  setAccessToken,
} from './token-store';
import type { AuthStrategy, MfaMethod } from './types';

/**
 * Sign-in requests say which app they come from: the API keeps one portal session per user, so a
 * portal sign-in replaces the user's previous portal session (docs/auth.md).
 */
const PORTAL_HEADERS = { 'X-Client-App': 'portal' };

/**
 * Sign-in and refresh calls never trigger the 401 → refresh flow (their 401 is an answer, and the
 * refresh would wait for itself) and show no global toast.
 */
const AUTH_CALL = { skipAuthRefresh: true, silent: true };

/**
 * Logout and step-up show no global toast either, but their 401 only ever means an expired access token
 * (a wrong step-up credential is a 400), so the HTTP layer refreshes and retries them like any request.
 */
const RENEWABLE_AUTH_CALL = { silent: true };

/** The step-up call is flagged, so the HTTP layer never holds its own 403 for another step-up. */
const STEP_UP_CALL = { ...RENEWABLE_AUTH_CALL, _stepUpRequest: true };

const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

const MFA_METHODS: readonly string[] = ['totp', 'recovery_code'] satisfies MfaMethod[];
const isMfaMethod = (value: string): value is MfaMethod => MFA_METHODS.includes(value);

// The API's shapes, validated at the boundary (spec Principle 6). Fields the app does not use are dropped.
const token = z.string().min(1);

/** `MeResponse`. Unknown permissions are ignored, not fatal. */
const meSchema = z
  .object({
    id: z.string(),
    email: z.string(),
    displayName: z.string(),
    locale: z.string(),
    roles: z.array(z.string()),
    permissions: z.array(z.string()).transform((list) => list.filter(isPermission)),
  })
  .transform(({ displayName, ...user }): SessionUser => ({ ...user, name: displayName }));

/** `LoginResponse` (the refresh answer), and the token half of the other answers. */
const tokenPairSchema = z.object({ accessToken: token, refreshToken: token });

/** `LoginResult`: tokens, or an MFA challenge (the fields of the other variant are null). */
const loginResultSchema = z.discriminatedUnion('mfaRequired', [
  z.object({
    mfaRequired: z.literal(true),
    challengeToken: token,
    methods: z
      .array(z.string())
      .nullish()
      .transform((list) => (list ?? []).filter(isMfaMethod)),
  }),
  tokenPairSchema.extend({ mfaRequired: z.literal(false) }),
]);

/** `MfaVerifyResponse`: tokens, plus a trusted-device token when the user asked to be remembered. */
const mfaVerifySchema = tokenPairSchema.extend({
  trustedDeviceToken: z.string().nullish(),
  trustedDeviceExpiresAt: z.string().nullish(),
});

/** `StepUpResponse`: a new access token for the same session. */
const stepUpSchema = z.object({ accessToken: token });

/** 4xx answers that mean "not now" (a timeout, the refresh endpoint's rate limit), not "no". */
const TRY_AGAIN_STATUSES = new Set([408, 429]);

/** The refresh was answered, and the answer was no: the session is over. */
const isRefused = (error: unknown) =>
  isAppError(error) &&
  error.status >= 400 &&
  error.status < 500 &&
  !TRY_AGAIN_STATUSES.has(error.status);

async function fetchMe(): Promise<SessionUser> {
  // Not `skipAuthRefresh`: a 401 here (an expired access token) is renewed like any other request.
  const { data } = await http.get<unknown>('/auth/me', { silent: true });
  return meSchema.parse(data);
}

/** Keeps the new tokens and loads the user. A session whose user cannot be loaded is not kept. */
async function startSession(tokens: { accessToken: string; refreshToken: string }) {
  saveTokens(tokens);
  try {
    return await fetchMe();
  } catch (error) {
    clearTokens();
    throw error;
  }
}

const noSession = (message: string) => new AppError({ code: 'UNAUTHORIZED', status: 401, message });

async function rotateTokens(): Promise<void> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw noSession('No refresh token is stored: the session cannot be renewed.');
  const startedAt = getAccessTokenVersion();
  const { data } = await http.post<unknown>('/auth/token/refresh', { refreshToken }, AUTH_CALL);
  const tokens = tokenPairSchema.parse(data);
  // Signed out (or in again) while the refresh was in flight: the answer belongs to a session that is
  // no longer this tab's, so it must not bring it back.
  if (getRefreshToken() !== refreshToken) throw noSession('The session ended during the refresh.');
  saveRefreshedTokens(tokens, startedAt);
}

/**
 * One refresh at a time. The API rotates the refresh token and treats a second use of the old one as
 * theft (it revokes the session), so concurrent callers (the bootstrap, StrictMode's second bootstrap,
 * the HTTP layer) must share the request.
 */
let refreshing: Promise<void> | null = null;

function refresh(): Promise<void> {
  refreshing ??= rotateTokens().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * Bearer tokens (docs/auth.md): the access token is kept in memory and sent as `Authorization`; the
 * refresh token is kept in sessionStorage and renews the pair after a 401 or a reload.
 */
export const tokenStrategy: AuthStrategy = {
  async login({ email, password }) {
    const trustedDeviceToken = getTrustedDeviceToken();
    const { data } = await http.post<unknown>(
      '/auth/login',
      { email, password, ...(trustedDeviceToken ? { trustedDeviceToken } : {}) },
      { ...AUTH_CALL, headers: PORTAL_HEADERS },
    );
    const result = loginResultSchema.parse(data);
    if (result.mfaRequired) {
      return { kind: 'mfa', challengeToken: result.challengeToken, methods: result.methods };
    }
    return { kind: 'signed-in', user: await startSession(result) };
  },

  async verifyMfa(input) {
    const { data } = await http.post<unknown>('/auth/mfa/verify', input, {
      ...AUTH_CALL,
      headers: PORTAL_HEADERS,
    });
    const result = mfaVerifySchema.parse(data);
    if (result.trustedDeviceToken) {
      saveTrustedDeviceToken(result.trustedDeviceToken, result.trustedDeviceExpiresAt);
    }
    return startSession(result);
  },

  async stepUp(input) {
    // A refresh in flight would store an older access token over the step-up's: let it finish first. Its
    // failure is not this call's (the post below meets the same dead session and says so).
    await refreshing?.catch(() => undefined);
    const { data } = await http.post<unknown>('/auth/step-up', input, STEP_UP_CALL);
    setAccessToken(stepUpSchema.parse(data).accessToken);
  },

  async logout() {
    try {
      await http.post('/auth/logout', undefined, RENEWABLE_AUTH_CALL);
    } finally {
      clearTokens();
    }
  },

  async fetchCurrentUser() {
    // After a reload only the refresh token is left: exchange it for a new pair first.
    if (!getAccessToken()) {
      if (!getRefreshToken()) return null; // nobody is signed in
      try {
        await refresh();
      } catch (error) {
        // Offline, a 5xx, a timeout or the rate limit: the session may still be valid, so keep the token.
        if (!isRefused(error)) throw error;
        clearTokens();
        return null;
      }
    }
    try {
      return await fetchMe();
    } catch (error) {
      if (!isAppError(error) || error.status !== 401) throw error;
      clearTokens();
      return null;
    }
  },

  refresh,

  prepareRequest(config) {
    const accessToken = getAccessToken();
    if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
    return config;
  },
};
