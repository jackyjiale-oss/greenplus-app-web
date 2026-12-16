import { PERMISSIONS, type Permission } from '@/config/permissions';
import type { SessionUser } from '@/stores/session-store';

/** The locale comes from the user's profile (`mockDb.profiles`), not from the account. */
export interface MockUser extends Omit<SessionUser, 'locale'> {
  password: string;
  /** The API roles the user holds (`GET /auth/me` returns them). */
  roles: string[];
  /** Whether signing in needs an MFA code (demo code 123456). */
  mfaEnabled: boolean;
}

/** Password of every demo account. Mock API only; the login page shows it when mocks are on. */
export const DEMO_PASSWORD = 'demo1234';

/** The MFA code and recovery code of the demo account that has MFA on (superadmin). */
export const DEMO_MFA_CODE = '123456';
export const DEMO_RECOVERY_CODE = 'AAAA-BBBB';

export const MOCK_USER_IDS = {
  superadmin: 'user-superadmin',
  staff: 'user-staff',
  companyadmin: 'user-companyadmin',
  user: 'user-plain',
} as const;
export type MockUserKey = keyof typeof MOCK_USER_IDS;

/** Demo sign-in emails (the login page shows them when mocks are on). */
export const DEMO_EMAILS = {
  superadmin: 'superadmin@example.com',
  staff: 'staff@example.com',
  companyadmin: 'companyadmin@example.com',
  user: 'user@example.com',
} as const;

/** The permissions the API's Admin role holds by default. */
export const ADMIN_ROLE_PERMISSIONS: readonly Permission[] = [
  'auth.user.view',
  'auth.user.create',
  'auth.user.lock',
  'auth.user.reset_password',
  'auth.user.revoke_sessions',
  'auth.user.reset_mfa',
  'auth.role.view',
  'auth.permission.view',
  'auth.audit.view',
  'notifications.delivery.view',
  'notifications.delivery.retry',
];

/**
 * Demo accounts: a super admin (every permission), a staff member (the Admin role), a company admin
 * and a plain user (neither holds a permission; the company admin's companies come from the API).
 */
export const MOCK_USERS: readonly MockUser[] = [
  {
    id: MOCK_USER_IDS.superadmin,
    name: 'Sara Superadmin',
    email: DEMO_EMAILS.superadmin,
    password: DEMO_PASSWORD,
    roles: ['SuperAdmin'],
    mfaEnabled: true,
    permissions: [...PERMISSIONS],
  },
  {
    id: MOCK_USER_IDS.staff,
    name: 'Sam Staff',
    email: DEMO_EMAILS.staff,
    password: DEMO_PASSWORD,
    roles: ['Admin'],
    mfaEnabled: false,
    permissions: [...ADMIN_ROLE_PERMISSIONS],
  },
  {
    id: MOCK_USER_IDS.companyadmin,
    name: 'Cara Companyadmin',
    email: DEMO_EMAILS.companyadmin,
    password: DEMO_PASSWORD,
    roles: ['User'],
    mfaEnabled: false,
    permissions: [],
  },
  {
    id: MOCK_USER_IDS.user,
    name: 'Uma User',
    email: DEMO_EMAILS.user,
    password: DEMO_PASSWORD,
    roles: ['User'],
    mfaEnabled: false,
    permissions: [],
  },
];
