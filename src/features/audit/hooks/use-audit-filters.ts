import { useListFilters } from '@/hooks/use-list-filters';
import type { UrlStateShape } from '@/hooks/use-url-state';

import { type dayParam, isRangeInvalid } from '../lib/date-range';

/** The URL filters of an audit list, its cursor paging and whether To is before From. */
export function useAuditFilters<
  S extends UrlStateShape & { from: typeof dayParam; to: typeof dayParam },
>(shape: S) {
  const list = useListFilters(shape, '-occurredAt');
  return { ...list, rangeInvalid: isRangeInvalid(list.filters.from, list.filters.to) };
}
