import type { MfaMethodResponse } from '@/api/generated/model';

import { initialAdminFiles, type MockAdminFile } from './fixtures/admin-files';
import { initialAdminUsers, type MockAdminUser } from './fixtures/admin-users';
import { initialAuditTrails, type MockAuditTrail } from './fixtures/audit-trails';
import { initialAuthAuditLogs, type MockAuthAuditLog } from './fixtures/auth-audit';
import {
  initialAppRoutes,
  initialCatalogueApps,
  type MockApp,
  type MockAppRoutes,
} from './fixtures/catalogue';
import { initialCompanies, type MockCompany } from './fixtures/companies';
import {
  initialCompanyApps,
  initialCompanyDevices,
  initialCompanyMembers,
  initialMemberGrants,
  type MockCompanyApp,
  type MockCompanyDevice,
  type MockCompanyMember,
  type MockGrant,
} from './fixtures/company-admin';
import { initialCompanyDatabases, type MockDatabase } from './fixtures/console-companies';
import { initialDeliveries, type MockDelivery } from './fixtures/deliveries';
import {
  initialPermissions,
  initialRoles,
  type MockPermission,
  type MockRole,
} from './fixtures/roles';
import { initialServiceClients, type MockServiceClient } from './fixtures/service-clients';
import { MOCK_USER_IDS } from './fixtures/users';

export interface MockSession {
  id: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  status: 'active' | 'replaced' | 'revoked';
  /** Epoch milliseconds until which the session counts as freshly re-authenticated. */
  stepUpUntil: number;
  /**
   * Whether that step-up proved a code (authenticator or recovery), the API's `amr` `otp`/`rcvr`. An
   * account with a confirmed MFA method needs it: a password step-up does not count for such an account.
   */
  stepUpWithCode: boolean;
  /** The client app the session is bound to: one active session per user and app. */
  app: 'portal' | null;
  /** What the sessions list shows (GET /auth/sessions). */
  deviceName: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

/** A device that skips MFA at sign-in; `token` is what the browser keeps (never listed). */
export interface MockTrustedDevice {
  id: string;
  userId: string;
  token: string;
  deviceName: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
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
  /** Trusted devices: one seeded for superadmin, the rest issued by `mfa/verify` with `rememberDevice`. */
  trustedDevices: MockTrustedDevice[];
  /** Profile edits by user id; absent until a user's first PUT. */
  profiles: Record<string, MockProfile>;
  /** MFA methods by user id (superadmin starts with one confirmed authenticator app). */
  mfaMethods: Record<string, MfaMethodResponse[]>;
  /** Company-admin API (`/cloud-verify/companies/{companyId}/...`): subscriptions, members, grants, devices. */
  companyApps: MockCompanyApp[];
  companyMembers: MockCompanyMember[];
  memberGrants: MockGrant[];
  companyDevices: MockCompanyDevice[];
  /** Staff console API (`/admin/cloud-verify/...`): the companies' databases, the catalogue and its route tables. */
  companyDatabases: MockDatabase[];
  catalogueApps: MockApp[];
  appRoutes: Record<string, MockAppRoutes>;
  /** Service clients (`/admin/cloud-verify/service-clients`): never a secret, only when it last changed. */
  serviceClients: MockServiceClient[];
  /** Staff console user administration (`/admin/auth/...`): users, roles, the permission list and the sign-in log. */
  adminUsers: MockAdminUser[];
  roles: MockRole[];
  permissions: MockPermission[];
  authAuditLogs: MockAuthAuditLog[];
  auditTrails: MockAuditTrail[];
  /** Notification deliveries (`/admin/notifications/deliveries`), with the dead letters that can be retried. */
  deliveries: MockDelivery[];
  /** Every user's files (`/admin/files`), read-only. */
  adminFiles: MockAdminFile[];
  /** The first answer of each `Idempotency-Key`, by route scope and key: the same key and body replays it. */
  idempotency: Record<string, MockIdempotentAnswer>;
}

export interface MockIdempotentAnswer {
  requestBody: string;
  status: number;
  responseBody: string;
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

const initialTrustedDevices = (): MockTrustedDevice[] => [
  {
    id: 'device-seed-1',
    userId: MOCK_USER_IDS.superadmin,
    token: `trusted.${MOCK_USER_IDS.superadmin}`,
    deviceName: 'Chrome on Windows',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    createdAt: '2026-11-20T09:00:00.000Z',
    expiresAt: '2027-12-20T09:00:00.000Z',
    lastUsedAt: '2026-12-10T08:30:00.000Z',
  },
];

/**
 * In-memory state of the mock backend. It lives as long as the page (a full reload resets it, and the
 * stored refresh token is then rejected) and is reset after every test (src/test/setup.ts calls resetMockDb).
 */
export const mockDb: MockDb = {
  sessions: [],
  usedRefreshTokens: {},
  companies: initialCompanies(),
  trustedDevices: initialTrustedDevices(),
  profiles: {},
  mfaMethods: initialMfaMethods(),
  companyApps: initialCompanyApps(),
  companyMembers: initialCompanyMembers(),
  memberGrants: initialMemberGrants(),
  companyDevices: initialCompanyDevices(),
  companyDatabases: initialCompanyDatabases(),
  catalogueApps: initialCatalogueApps(),
  appRoutes: initialAppRoutes(),
  serviceClients: initialServiceClients(),
  adminUsers: initialAdminUsers(),
  roles: initialRoles(),
  permissions: initialPermissions(),
  authAuditLogs: initialAuthAuditLogs(),
  auditTrails: initialAuditTrails(),
  deliveries: initialDeliveries(),
  adminFiles: initialAdminFiles(),
  idempotency: {},
};

export function resetMockDb(): void {
  mockDb.sessions = [];
  mockDb.usedRefreshTokens = {};
  mockDb.companies = initialCompanies();
  mockDb.trustedDevices = initialTrustedDevices();
  mockDb.profiles = {};
  mockDb.mfaMethods = initialMfaMethods();
  mockDb.companyApps = initialCompanyApps();
  mockDb.companyMembers = initialCompanyMembers();
  mockDb.memberGrants = initialMemberGrants();
  mockDb.companyDevices = initialCompanyDevices();
  mockDb.companyDatabases = initialCompanyDatabases();
  mockDb.catalogueApps = initialCatalogueApps();
  mockDb.appRoutes = initialAppRoutes();
  mockDb.serviceClients = initialServiceClients();
  mockDb.adminUsers = initialAdminUsers();
  mockDb.roles = initialRoles();
  mockDb.permissions = initialPermissions();
  mockDb.authAuditLogs = initialAuthAuditLogs();
  mockDb.auditTrails = initialAuditTrails();
  mockDb.deliveries = initialDeliveries();
  mockDb.adminFiles = initialAdminFiles();
  mockDb.idempotency = {};
}
