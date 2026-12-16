import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  disableCompanyApp,
  enableCompanyApp,
  subscribeCompanyApp,
  updateCompanyApp,
} from '@/api/generated/endpoints/cloud-verification-administration/cloud-verification-administration';
import { etagOf, http, withIfMatch } from '@/core/api';
import { companyAppsQueryKey } from '@/features/company-devices';

import {
  type EditSubscriptionValues,
  type SubscribeValues,
  subscriptionSchema,
  toRequest,
} from '../schemas/subscription';
import type { Subscription } from '../types';
import { companiesQueryKey } from './companies';

/** A subscription with the ETag it was read under. */
export interface SubscriptionWithEtag {
  data: Subscription;
  etag: string | undefined;
}

/**
 * One subscription with its ETag, read when its edit dialog opens. Through `http`, as the company
 * detail is: the generated mutator returns only the body.
 */
export function subscriptionQueryOptions(companyId: string, companyAppId: string) {
  return queryOptions({
    queryKey: [...companiesQueryKey, 'detail', companyId, 'subscription', companyAppId],
    queryFn: async ({ signal }): Promise<SubscriptionWithEtag> => {
      const response = await http.get(
        `/admin/cloud-verify/companies/${encodeURIComponent(companyId)}/apps/${encodeURIComponent(companyAppId)}`,
        { signal },
      );
      return { data: subscriptionSchema.parse(response.data), etag: etagOf(response.headers) };
    },
  });
}

/**
 * The list (shared with the company portal, so its seat counts stay in step), the company detail, and
 * everything the company portal holds for the company (members' grants and devices follow the subscription).
 */
function useRefreshAfterSave(companyId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: companyAppsQueryKey(companyId) }),
      queryClient.invalidateQueries({ queryKey: companiesQueryKey }),
      queryClient.invalidateQueries({ queryKey: ['company', companyId] }),
    ]);
}

/** Subscribes the company to an app. The dialog shows the errors (400, 409), so it is silent. */
export function useSubscribe(companyId: string) {
  const refresh = useRefreshAfterSave(companyId);
  return useMutation({
    meta: { silent: true },
    mutationFn: (values: SubscribeValues) =>
      subscribeCompanyApp(companyId, { appId: values.appId, ...toRequest(values) }),
    onSuccess: refresh,
  });
}

export interface UpdateSubscriptionVariables {
  values: EditSubscriptionValues;
  etag: string | undefined;
}

/** Saves a subscription conditionally on `etag`. The dialog shows the errors (400, 409, 412), so it is silent. */
export function useUpdateSubscription(companyId: string, companyAppId: string) {
  const refresh = useRefreshAfterSave(companyId);
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ values, etag }: UpdateSubscriptionVariables) =>
      updateCompanyApp(
        companyId,
        companyAppId,
        toRequest(values),
        etag ? withIfMatch(etag) : undefined,
      ),
    onSuccess: refresh,
  });
}

/** Disable (with a reason, shown by the reason dialog) and enable. */
export function useSubscriptionStatus(companyId: string, companyAppId: string) {
  const refresh = useRefreshAfterSave(companyId);
  const disable = useMutation({
    mutationFn: (reason: string) => disableCompanyApp(companyId, companyAppId, { reason }),
    meta: { silent: true },
    onSettled: refresh,
  });
  const enable = useMutation({
    mutationFn: () => enableCompanyApp(companyId, companyAppId),
    onSettled: refresh,
  });
  return {
    disable: (reason: string) => disable.mutateAsync(reason),
    enable: () => enable.mutateAsync(),
    isPending: enable.isPending,
  };
}
