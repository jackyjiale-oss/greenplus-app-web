import type { PermissionResponse } from '@/api/generated/model';
import { PERMISSIONS, type Permission } from '@/config/permissions';

import { ADMIN_ROLE_PERMISSIONS } from './users';

/** A role of the API's Auth module. `version` feeds the ETag (`"role-<id>-<version>"`), shared by every role update. */
export interface MockRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  createdAt: string;
  permissionIds: string[];
  version: number;
}

export type MockPermission = PermissionResponse;

export const ROLE_IDS = {
  superAdmin: 'role-superadmin',
  admin: 'role-admin',
  user: 'role-user',
  helpDesk: 'role-helpdesk',
} as const;

/** The deprecated permission: no module declares it any more, and no role holds it. */
export const LEGACY_PERMISSION_CODE = 'auth.legacy.export';

export const permissionId = (code: string): string => `perm-${code}`;

const MODULE_NAMES: Record<string, string> = {
  auth: 'auth',
  cloudverify: 'companies',
  files: 'files',
  notifications: 'notifications',
  audit: 'audit',
};

const words = (text: string): string => text.replace(/_/g, ' ');
const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function toPermission(code: string): MockPermission {
  const [module = 'auth', resource = '', action = ''] = code.split('.');
  const subject = words(resource);
  const verb = words(action);
  return {
    id: permissionId(code),
    code,
    module: MODULE_NAMES[module] ?? module,
    name: capitalise(`${verb} ${subject}`),
    description: `Allows the holder to ${verb} ${subject} (${code}).`,
    isDeprecated: false,
  };
}

export const initialPermissions = (): MockPermission[] => [
  ...PERMISSIONS.map(toPermission),
  {
    id: permissionId(LEGACY_PERMISSION_CODE),
    code: LEGACY_PERMISSION_CODE,
    module: 'auth',
    name: 'Export legacy',
    description: 'No longer declared by any module; it cannot be granted again.',
    isDeprecated: true,
  },
];

const idsOf = (codes: readonly Permission[]): string[] => codes.map(permissionId);

export const initialRoles = (): MockRole[] => [
  {
    id: ROLE_IDS.superAdmin,
    name: 'SuperAdmin',
    description: 'Every permission; manages the other administrators.',
    isSystem: true,
    createdAt: '2026-01-01T08:00:00.000Z',
    permissionIds: idsOf(PERMISSIONS),
    version: 1,
  },
  {
    id: ROLE_IDS.admin,
    name: 'Admin',
    description: 'Day-to-day administration of users and deliveries.',
    isSystem: true,
    createdAt: '2026-01-01T08:00:01.000Z',
    permissionIds: idsOf(ADMIN_ROLE_PERMISSIONS),
    version: 1,
  },
  {
    id: ROLE_IDS.user,
    name: 'User',
    description: 'A signed-in user with no administrative permission.',
    isSystem: true,
    createdAt: '2026-01-01T08:00:02.000Z',
    permissionIds: [],
    version: 1,
  },
  {
    id: ROLE_IDS.helpDesk,
    name: 'Help desk',
    description: 'Looks users up and resets their passwords.',
    isSystem: false,
    createdAt: '2026-02-01T09:00:00.000Z',
    permissionIds: idsOf(['auth.user.view', 'auth.user.reset_password']),
    version: 1,
  },
];
