/**
 * Every browser-storage key the app uses (spec §6.5). Use these constants, never string literals.
 * Keys are namespaced with the app prefix automatically.
 * Never add personal data here (the refresh token, in sessionStore, and the trusted-device token are the only auth values kept): see docs/security.md.
 */
export const STORAGE_KEYS = {
  /** Theme preference (light / dark / system). Also read before first paint by index.html. */
  theme: 'theme',
  /** Preferred UI language. */
  locale: 'locale',
  /** Persisted UI layout preferences (sidebar collapsed, …). */
  ui: 'ui',
  /** The refresh token, in sessionStore only (the access token is never stored). */
  refreshToken: 'refreshToken',
  /** The trusted-device token that lets MFA be skipped on this browser, in localStore. */
  trustedDevice: 'trustedDevice',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
