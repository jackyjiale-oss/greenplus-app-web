import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

import { env } from '@/config/env';
import type { Permission } from '@/config/permissions';

/** The signed-in user as the auth layer knows it. Never persisted (it contains personal data). */
export interface SessionUser {
  id: string;
  /** The API's `displayName`. */
  name: string;
  email: string;
  /** The API roles the user holds (`MeResponse.roles`). */
  roles: readonly string[];
  /** The user's preferred locale, from their profile (`MeResponse.locale`). */
  locale: string;
  permissions: readonly Permission[];
}

/** Starts `unknown`; the auth layer's bootstrap `/auth/me` call is meant to settle it. */
export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

/**
 * Why the last session ended: the user signed out, it could no longer be renewed, or the account
 * signed in somewhere else (one portal session per user). Null while signed in, or when nobody was.
 */
export type SessionEndReason = 'signed-out' | 'expired' | 'replaced';

interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
  endReason: SessionEndReason | null;
  /** Signs the user in and forgets why the previous session ended. */
  setUser: (user: SessionUser) => void;
  /** Signs out, recording why (no reason: nobody was signed in, or the cause is unknown). */
  clear: (reason?: SessionEndReason) => void;
}

/**
 * Session identity (spec §6.4): who is signed in and what they may do. The auth layer
 * sets this after `/auth/me` or login and clears it on logout or expiry. It lives in memory only; on
 * reload the refresh token in sessionStorage restores it (refresh, then `/auth/me`).
 * This is session state, not cached query data.
 */
export const useSessionStore = create<SessionState>()(
  devtools(
    (set) => ({
      status: 'unknown',
      user: null,
      endReason: null,
      setUser: (user) => {
        set({ status: 'authenticated', user, endReason: null }, undefined, 'session/setUser');
      },
      clear: (reason) => {
        set(
          { status: 'anonymous', user: null, endReason: reason ?? null },
          undefined,
          'session/clear',
        );
      },
    }),
    { name: 'session-store', enabled: env.isDev && !env.isTest },
  ),
);

const NO_PERMISSIONS: readonly Permission[] = [];

export const useSessionUser = () => useSessionStore((state) => state.user);
export const useSessionStatus = () => useSessionStore((state) => state.status);
export const useSessionEndReason = () => useSessionStore((state) => state.endReason);
export const usePermissions = () =>
  useSessionStore((state) => state.user?.permissions ?? NO_PERMISSIONS);
