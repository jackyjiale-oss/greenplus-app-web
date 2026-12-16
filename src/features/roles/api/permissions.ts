import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listPermissions } from '@/api/generated/endpoints/auth-administration/auth-administration';

import { ALL_PAGE_SIZE, fetchAllPages } from './all-pages';
import { permissionSchema } from '../schemas/role';
import type { Permission } from '../types';

const permissionsSchema = z.array(permissionSchema);

/** Every console permission query starts with this key. */
export const permissionsQueryKey = ['console', 'permissions'] as const;

/**
 * Every current permission (deprecated ones left out), for the picker: reads every page (see
 * `fetchAllPages`).
 */
export function allPermissionsQueryOptions() {
  return queryOptions({
    queryKey: [...permissionsQueryKey, 'all'],
    queryFn: ({ signal }): Promise<Permission[]> =>
      fetchAllPages(async (cursor) => {
        const raw = await listPermissions(
          { includeDeprecated: false, pageSize: ALL_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
          undefined,
          signal,
        );
        return { items: permissionsSchema.parse(raw.items), nextCursor: raw.nextCursor };
      }, 'permissions'),
  });
}

const byCode = (a: Permission, b: Permission) => a.code.localeCompare(b.code);

/** Groups permissions by module; the modules and the permissions in each are sorted by code. */
export function groupPermissions(
  permissions: readonly Permission[],
): { module: string; permissions: Permission[] }[] {
  const groups = new Map<string, Permission[]>();
  for (const permission of permissions) {
    const group = groups.get(permission.module);
    if (group) group.push(permission);
    else groups.set(permission.module, [permission]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, items]) => ({ module, permissions: items.sort(byCode) }));
}
