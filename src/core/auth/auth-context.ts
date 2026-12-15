import { createContext } from 'react';

import type { Permission } from '@/config/permissions';
import type { SessionEndReason, SessionUser } from '@/stores/session-store';

import type { LoginCredentials, LoginOutcome, MfaInput } from './types';

export interface AuthContextValue {
  user: SessionUser | null;
  isAuthenticated: boolean;
  /** True until the bootstrap (refresh, then `/auth/me`) settles. */
  isLoading: boolean;
  /** Why the last session ended (signed out, expired, replaced), or null. */
  endReason: SessionEndReason | null;
  /** Signs in, or returns the MFA challenge to answer with `verifyMfa` (still signed out then). */
  login: (credentials: LoginCredentials) => Promise<LoginOutcome>;
  /** Answers the MFA challenge from `login` and signs the user in. */
  verifyMfa: (input: MfaInput) => Promise<SessionUser>;
  /** Re-reads the signed-in user from `/auth/me` (after a profile change). Keeps cached data. */
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
