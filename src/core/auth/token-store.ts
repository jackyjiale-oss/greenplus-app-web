import { z } from 'zod';

import { localStore, sessionStore, STORAGE_KEYS } from '@/core/storage';

/**
 * Where the token strategy keeps its tokens (docs/auth.md, docs/security.md). Internal to core/auth.
 *
 * - The access token lives in this module only: never in any storage, so a reload drops it.
 * - The refresh token lives only in sessionStorage: it survives a reload of this tab and dies with it.
 * - The trusted-device token (lets MFA be skipped on this browser) is the only auth value in localStorage.
 */
let accessToken: string | null = null;

/**
 * Counts the changes to the access token. A refresh notes it when it starts, and gives its new access token
 * up when the count has moved on: something newer (a step-up) stored its own meanwhile.
 */
let accessTokenVersion = 0;

const tokenSchema = z.string().min(1);

export function getAccessToken(): string | null {
  return accessToken;
}

/** Which access token this is: it changes whenever one is stored or forgotten (see `saveRefreshedTokens`). */
export function getAccessTokenVersion(): number {
  return accessTokenVersion;
}

export function getRefreshToken(): string | null {
  return sessionStore.get(STORAGE_KEYS.refreshToken, { schema: tokenSchema });
}

/** Keeps a new pair, from a sign-in or a refresh (which rotates the refresh token). */
export function saveTokens(tokens: { accessToken: string; refreshToken: string }): void {
  accessToken = tokens.accessToken;
  accessTokenVersion += 1;
  sessionStore.set(STORAGE_KEYS.refreshToken, tokens.refreshToken);
}

/**
 * Keeps the pair a refresh returned. The rotated refresh token is always saved (the old one is spent), but
 * the access token only when none was stored since the refresh started (`startedAt`, from
 * `getAccessTokenVersion`): a step-up's token is newer than this answer, whose `auth_time` predates it.
 */
export function saveRefreshedTokens(
  tokens: { accessToken: string; refreshToken: string },
  startedAt: number,
): void {
  sessionStore.set(STORAGE_KEYS.refreshToken, tokens.refreshToken);
  if (accessTokenVersion !== startedAt) return;
  accessToken = tokens.accessToken;
  accessTokenVersion += 1;
}

/** Replaces only the access token (step-up issues a new one for the same session). */
export function setAccessToken(token: string): void {
  accessToken = token;
  accessTokenVersion += 1;
}

/** Forgets the session's tokens. The trusted-device token stays: it belongs to the browser, not the session. */
export function clearTokens(): void {
  accessToken = null;
  accessTokenVersion += 1;
  sessionStore.remove(STORAGE_KEYS.refreshToken);
}

/** Forgets only the in-memory access token; the stored refresh token can renew it. */
export function forgetAccessToken(): void {
  accessToken = null;
}

export function getTrustedDeviceToken(): string | null {
  return localStore.get(STORAGE_KEYS.trustedDevice, { schema: tokenSchema });
}

/** Keeps the trusted-device token until the API says it expires (forever when it does not say). */
export function saveTrustedDeviceToken(token: string, expiresAt: string | null | undefined): void {
  const expiry = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  localStore.set(
    STORAGE_KEYS.trustedDevice,
    token,
    Number.isFinite(expiry) ? { ttlMs: Math.max(expiry - Date.now(), 0) } : undefined,
  );
}

/** Forgets the trusted-device token, so the next sign-in in this browser asks for MFA again. */
export function forgetTrustedDevice(): void {
  localStore.remove(STORAGE_KEYS.trustedDevice);
}
