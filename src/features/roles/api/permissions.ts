import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listPermissions } from '@/api/generated/endpoints/auth-administration/auth-administration';
import { logger } from '@/core/logger';

import { permissionSchema } from '../schemas/role';
import type { Permission } from '../types';

const permissionsSchema = z.array(permissionSchema);

/** Every console permission query starts with this key. */
export const permissionsQueryKey = ['console', 'permissions'] as const;

const ALL_PAGE_SIZE = 100;

/**
 * Every current permission (deprecated ones left out), for the picker: follows `nextCursor` until there is
 * none. A cursor the API repeats would loop for ever and a stop there would hide permissions, so it fails
 * (and is logged) instead.
 */
export function allPermissionsQueryOptions() {
  return queryOptions({
    queryKey: [...permissionsQueryKey, 'all'],
    queryFn: async ({ signal }): Promise<Permission[]> => {
      const permissions: Permission[] = [];
      const seen = new Set<string>();
      let cursor: string | undefined;
      for (;;) {
        const raw = await listPermissions(
          {
            includeDeprecated: false,
            pageSize: ALL_PAGE_SIZE,
            ...(cursor ? { cursor } : {}),
          },
          undefined,
          signal,
        );
        permissions.push(...permissionsSchema.parse(raw.items));
        const next = raw.nextCursor ?? undefined;
        if (!next) break;
        if (seen.has(next)) {
          const error = new Error('The permissions list repeated a page cursor.');
          logger.error('Permissions pager looped', { error, cursor: next });
          throw error;
        }
        seen.add(next);
        cursor = next;
      }
      return permissions;
    },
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
