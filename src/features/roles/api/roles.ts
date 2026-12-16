import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listRoles } from '@/api/generated/endpoints/auth-administration/auth-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { ALL_PAGE_SIZE, fetchAllPages } from './all-pages';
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

/**
 * Every role, by name, for a picker: reads every page (see `fetchAllPages`).
 */
export function allRolesQueryOptions() {
  return queryOptions({
    queryKey: [...rolesQueryKey, 'all'],
    queryFn: async ({ signal }): Promise<RoleListItem[]> => {
      const roles = await fetchAllPages(async (cursor) => {
        const raw = await listRoles(
          { pageSize: ALL_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
          undefined,
          signal,
        );
        return { items: rolesSchema.parse(raw.items), nextCursor: raw.nextCursor };
      }, 'roles');
      return roles.sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
