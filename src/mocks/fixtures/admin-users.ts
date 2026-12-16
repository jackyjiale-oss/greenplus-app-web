import type { UserResponse } from '@/api/generated/model';

import { initialCompanyMembers } from './company-admin';
import { ROLE_IDS } from './roles';
import { DEMO_EMAILS, MOCK_USER_IDS, MOCK_USERS } from './users';

/**
 * A user of the staff console's user administration: the API's `UserResponse` without `mfaEnabled` (read
 * from `mockDb.mfaMethods`) and with `roles` kept as ids. `version` feeds the ETag (`"user-<id>-<version>"`).
 */
export type MockAdminUser = Omit<UserResponse, 'mfaEnabled' | 'roles'> & {
  roleIds: string[];
  version: number;
};

const BASE_MS = Date.UTC(2026, 0, 5, 8, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;
const dayIso = (n: number): string => new Date(BASE_MS + n * DAY_MS).toISOString();

const SUSPENDED_EMAIL = 'user20@acme.test';

export const initialAdminUsers = (): MockAdminUser[] => {
  const people = new Map<string, { id: string; email: string; displayName: string }>();
  for (const user of MOCK_USERS) {
    people.set(user.email, { id: user.id, email: user.email, displayName: user.name });
  }
  for (const member of initialCompanyMembers()) {
    if (!people.has(member.email)) {
      people.set(member.email, {
        id: member.userId,
        email: member.email,
        displayName: member.displayName,
      });
    }
  }
  return [...people.values()].map((person, index) => {
    const suspended = person.email === SUSPENDED_EMAIL;
    const createdAt = dayIso(index);
    return {
      id: person.id,
      email: person.email,
      emailConfirmed: true,
      displayName: person.displayName,
      locale: 'en',
      timeZone: 'Asia/Kuala_Lumpur',
      status: suspended ? 'Suspended' : 'Active',
      hasPassword: true,
      isLockedOut: suspended,
      lockoutEnd: suspended ? '2027-12-31T00:00:00.000Z' : null,
      lastLoginAt: suspended ? null : dayIso(index + 100),
      passwordChangedAt: createdAt,
      createdAt,
      roleIds:
        person.email === DEMO_EMAILS.superadmin
          ? [ROLE_IDS.superAdmin]
          : person.id === MOCK_USER_IDS.staff
            ? [ROLE_IDS.admin]
            : [ROLE_IDS.user],
      version: 1,
    };
  });
};
