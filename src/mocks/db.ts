import type { MfaMethodResponse } from '@/api/generated/model';

import {
  MOCK_COMPANIES,
  MOCK_MEMBERSHIPS,
  type MockCompany,
  type MockMembership,
} from './fixtures/companies';
import { MOCK_USER_IDS } from './fixtures/users';

export interface MockSession {
  id: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  status: 'active' | 'replaced' | 'revoked';
  /** Epoch milliseconds until which the session counts as freshly re-authenticated. */
  stepUpUntil: number;
  /** The client app the session is bound to: one active session per user and app. */
  app: 'portal' | null;
}

/** The editable profile fields of a user; `version` feeds the ETag (`"me-<version>"`). */
export interface MockProfile {
  displayName: string;
  locale: string;
  timeZone: string;
  version: number;
}

interface MockDb {
  sessions: MockSession[];
  /** Refresh tokens that were rotated away, mapped to the id of their session (reuse revokes it). */
  usedRefreshTokens: Record<string, string>;
  companies: MockCompany[];
  memberships: MockMembership[];
  /** Trusted-device tokens issued by `mfa/verify` with `rememberDevice`. */
  trustedDevices: string[];
  /** Profile edits by user id; absent until a user's first PUT. */
  profiles: Record<string, MockProfile>;
  /** MFA methods by user id (superadmin starts with one confirmed authenticator app). */
  mfaMethods: Record<string, MfaMethodResponse[]>;
}

const initialMfaMethods = (): Record<string, MfaMethodResponse[]> => ({
  [MOCK_USER_IDS.superadmin]: [
    {
      id: 'mfa-seed-totp',
      type: 'Totp',
      label: 'Authenticator app',
      confirmed: true,
      createdAt: '2026-01-05T08:00:00.000Z',
      confirmedAt: '2026-01-05T08:02:00.000Z',
      lastUsedAt: '2026-12-01T09:30:00.000Z',
    },
  ],
});

/**
 * In-memory state of the mock backend. It lives as long as the page (a full reload resets it, and the
 * stored refresh token is then rejected) and is reset after every test (src/test/setup.ts calls resetMockDb).
 */
export const mockDb: MockDb = {
  sessions: [],
  usedRefreshTokens: {},
  companies: [...MOCK_COMPANIES],
  memberships: [...MOCK_MEMBERSHIPS],
  trustedDevices: [],
  profiles: {},
  mfaMethods: initialMfaMethods(),
};

export function resetMockDb(): void {
  mockDb.sessions = [];
  mockDb.usedRefreshTokens = {};
  mockDb.companies = [...MOCK_COMPANIES];
  mockDb.memberships = [...MOCK_MEMBERSHIPS];
  mockDb.trustedDevices = [];
  mockDb.profiles = {};
  mockDb.mfaMethods = initialMfaMethods();
}
