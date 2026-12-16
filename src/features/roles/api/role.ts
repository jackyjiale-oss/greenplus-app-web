import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createRole,
  deleteRole,
  setRolePermissions,
  updateRole,
} from '@/api/generated/endpoints/auth-administration/auth-administration';
import { etagOf, http, withIfMatch } from '@/core/api';
import { useAuth } from '@/core/auth';

import { type RoleFormValues, roleDetailSchema } from '../schemas/role';
import type { RoleDetail } from '../types';
import { rolesQueryKey } from './roles';

/** A role with the ETag it was read under, which an edit and a permission change send as `If-Match`. */
export interface RoleWithEtag {
  data: RoleDetail;
  etag: string | undefined;
}

/**
 * Reads the role through `http` rather than the generated client, which drops the headers: an edit needs
 * the ETag (docs/data-fetching.md, "Reads that need an ETag"). No `placeholderData`, so another role never
 * shows while this one loads.
 */
export function roleQueryOptions(roleId: string) {
  return queryOptions({
    queryKey: [...rolesQueryKey, 'detail', roleId],
    queryFn: async ({ signal }): Promise<RoleWithEtag> => {
      const response = await http.get(`/admin/auth/roles/${encodeURIComponent(roleId)}`, {
        signal,
      });
      return { data: roleDetailSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

/** Creates a role (with no permissions) and refreshes the lists. The dialog shows the errors. */
export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (values: RoleFormValues): Promise<{ id: string }> => createRole(values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rolesQueryKey }),
  });
}

export interface UpdateRoleVariables {
  values: RoleFormValues;
  etag: string | undefined;
}

/** Renames a role, conditionally on `etag`. The dialog shows the errors, so it is silent. */
export function useUpdateRole(roleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, etag }: UpdateRoleVariables) =>
      updateRole(roleId, values, etag ? withIfMatch(etag) : undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rolesQueryKey }),
  });
}

/**
 * Deletes a role. Its detail query is dropped first, so the page that is still showing it does not refetch
 * a role that is gone. Users lose the role, so their queries refresh too (a literal key: `roles` does not
 * import `users`).
 */
export function useDeleteRole(roleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteRole(roleId),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: [...rolesQueryKey, 'detail', roleId] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rolesQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['console', 'users'] }),
      ]);
    },
  });
}

export interface SetRolePermissionsVariables {
  permissionIds: string[];
  etag: string | undefined;
}

/**
 * Replaces the role's permissions with `permissionIds`, conditionally on `etag`. It refreshes the roles and
 * the users, whose permissions follow their roles. The users' key is a literal because `roles` does not
 * import `users`. It also re-reads the signed-in user's permissions. The form shows the errors, so it is silent.
 */
export function useSetRolePermissions(roleId: string) {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ permissionIds, etag }: SetRolePermissionsVariables) =>
      setRolePermissions(roleId, { permissionIds }, etag ? withIfMatch(etag) : undefined),
    // The signed-in user may hold this role, so their own permissions are read again (cheap, and always right).
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: rolesQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['console', 'users'] }),
        refreshUser(),
      ]),
  });
}
