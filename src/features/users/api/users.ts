import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import {
  createUser,
  listUsers,
} from '@/api/generated/endpoints/auth-administration/auth-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { type CreateUserValues, userListItemSchema } from '../schemas/user';
import type { UserListItem, UserStatus } from '../types';

const usersSchema = z.array(userListItemSchema);

/** Every console user query starts with this key, so one invalidation refreshes them all. */
export const usersQueryKey = ['console', 'users'] as const;

export type UsersParams = CursorParams & { search?: string; status?: UserStatus };

/** One page of users; the items are parsed at the boundary. */
export function usersQueryOptions(params: UsersParams) {
  return queryOptions({
    queryKey: [...usersQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<UserListItem>> => {
      const raw = await listUsers(params, undefined, signal);
      return toCursorPage({ ...raw, items: usersSchema.parse(raw.items) });
    },
    placeholderData: (previous) => previous,
  });
}

/**
 * Invites a user and refreshes the lists. `roleIds` is left out when none are chosen, so the API gives the
 * default role (and a caller without `auth.user.assign_roles` is never refused). Errors are the dialog's.
 */
export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CreateUserValues): Promise<{ id: string }> =>
      createUser({
        email: values.email,
        displayName: values.displayName,
        locale: values.locale,
        ...(values.roleIds.length > 0 ? { roleIds: values.roleIds } : {}),
      }),
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersQueryKey }),
  });
}
