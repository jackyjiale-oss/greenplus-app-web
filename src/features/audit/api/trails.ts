import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listAuditTrails } from '@/api/generated/endpoints/audit-administration/audit-administration';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { dayRangeParams } from '../lib/date-range';
import { auditTrailEntrySchema } from '../schemas/trail';
import type { AuditTrailEntry, EntityChangeAction } from '../types';

const trailsSchema = z.array(auditTrailEntrySchema);

export const auditTrailsQueryKey = ['console', 'audit', 'trails'] as const;

export interface TrailFilters {
  module?: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  changeSetId?: string;
  action?: EntityChangeAction;
  /** `yyyy-MM-dd`, a whole local day: the request sends the local start of From and the local end of To. */
  from?: string;
  to?: string;
}

/** One page of the audit trail; the items, and the `changes` object in each, are parsed at the boundary. */
export function auditTrailsQueryOptions(params: CursorParams & TrailFilters) {
  return queryOptions({
    queryKey: [...auditTrailsQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<AuditTrailEntry>> => {
      const raw = await listAuditTrails(
        { ...params, ...dayRangeParams(params.from, params.to) },
        undefined,
        signal,
      );
      return toCursorPage({ ...raw, items: trailsSchema.parse(raw.items) });
    },
    placeholderData: (previous) => previous,
  });
}
