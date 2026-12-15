import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import { changePassword } from '@/api/generated/endpoints/auth/auth';
import { etagOf, http, toAppError, withIfMatch } from '@/core/api';

import { type Profile, profileSchema, type ProfileFormValues } from '../schemas/account';

/** The cache key of the signed-in user's profile with its ETag. */
export const profileQueryKey = ['account', 'profile'] as const;

/** A profile with the ETag it was read under, which the next update must send back as `If-Match`. */
export interface ProfileWithEtag {
  data: Profile;
  etag: string | undefined;
}

function parse(response: { data: unknown; headers: unknown }): ProfileWithEtag {
  return { data: profileSchema.parse(response.data), etag: etagOf(response.headers) };
}

/**
 * Reads `/auth/me` through `http` rather than the generated client: the generated mutator returns only the
 * body, and an update needs the ETag from the headers (docs/data-fetching.md, "Reads that need an ETag").
 */
export function profileQueryOptions() {
  return queryOptions({
    queryKey: profileQueryKey,
    queryFn: async ({ signal }): Promise<ProfileWithEtag> =>
      parse(await http.get('/auth/me', { signal })),
  });
}

/**
 * Saves the profile conditionally on `etag` and puts the answer, with its new ETag, into the cache. The
 * component shows the errors (400 field errors, 412 stale), so the shared mutation toast is off.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({
      values,
      etag,
    }: {
      values: ProfileFormValues;
      etag: string | undefined;
    }): Promise<ProfileWithEtag> => {
      try {
        return parse(await http.put('/auth/me', values, etag ? withIfMatch(etag) : undefined));
      } catch (error) {
        throw toAppError(error);
      }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(profileQueryKey, saved);
    },
  });
}

/** Changes the password. A wrong current password is a 400 with field errors, shown by the form. */
export function useChangePassword() {
  return useMutation({
    meta: { silent: true },
    gcTime: 0, // the variables hold plaintext passwords: do not keep them in the MutationCache
    mutationFn: (values: { currentPassword: string; newPassword: string }) =>
      changePassword(values),
  });
}
