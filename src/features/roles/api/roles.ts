import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listRoles } from '@/api/generated/endpoints/auth-administration/auth-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import { logger } from '@/core/logger';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { roleListItemSchema } from '../schemas/role';
import type { RoleListItem } from '../types';

const rolesSchema = z.array(roleListItemSchema);

/** Every console role query starts with this key, so one invalidation refreshes them all. */
export const rolesQueryKey = ['console', 'roles'] as const;

/** One page of roles; the items are parsed at the boundary. */
export function rolesQueryOptions(params: CursorParams) {
  return queryOptions({
    queryKey: [...rolesQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<RoleListItem>> => {
      const raw = await listRoles(params, undefined, signal);
      return toCursorPage({ ...raw, items: rolesSchema.parse(raw.items) });
    },
    placeholderData: (previous) => previous,
  });
}

const ALL_PAGE_SIZE = 100;

/**
 * Every role, by name, for a picker: follows `nextCursor` until there is none. A cursor the API repeats
 * would loop for ever and a stop there would hide roles, so it fails (and is logged) instead.
 */
export function allRolesQueryOptions() {
  return queryOptions({
    queryKey: [...rolesQueryKey, 'all'],
    queryFn: async ({ signal }): Promise<RoleListItem[]> => {
      const roles: RoleListItem[] = [];
      const seen = new Set<string>();
      let cursor: string | undefined;
      for (;;) {
        const raw = await listRoles(
          { pageSize: ALL_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
          undefined,
          signal,
        );
        roles.push(...rolesSchema.parse(raw.items));
        const next = raw.nextCursor ?? undefined;
        if (!next) break;
        if (seen.has(next)) {
          const error = new Error('The roles list repeated a page cursor.');
          logger.error('Roles pager looped', { error, cursor: next });
          throw error;
        }
        seen.add(next);
        cursor = next;
      }
      return roles.sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
