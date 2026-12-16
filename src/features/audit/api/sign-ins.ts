import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listAuditLogs } from '@/api/generated/endpoints/auth-administration/auth-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { dayRangeParams } from '../lib/date-range';
import { signInEntrySchema } from '../schemas/trail';
import type { SignInEntry } from '../types';

const signInsSchema = z.array(signInEntrySchema);

export const signInsQueryKey = ['console', 'audit', 'sign-ins'] as const;

export interface SignInFilters {
  userId?: string;
  eventType?: string;
  succeeded?: boolean;
  /** `yyyy-MM-dd`, a whole local day: the request sends the local start of From and the local end of To. */
  from?: string;
  to?: string;
}

/** One page of the sign-in log (the auth audit log). */
export function signInsQueryOptions(params: CursorParams & SignInFilters) {
  return queryOptions({
    queryKey: [...signInsQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<SignInEntry>> => {
      const raw = await listAuditLogs(
        { ...params, ...dayRangeParams(params.from, params.to) },
        undefined,
        signal,
      );
      return toCursorPage({ ...raw, items: signInsSchema.parse(raw.items) });
    },
    placeholderData: (previous) => previous,
  });
}
