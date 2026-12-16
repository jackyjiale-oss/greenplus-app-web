import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { type UrlStateShape, type UrlStateUpdate, useUrlState } from '@/hooks/use-url-state';

import { type dayParam, isRangeInvalid } from '../lib/date-range';

/**
 * The URL filters of an audit list, its cursor paging and whether To is before From. Every filter change
 * goes through `setFilters`, which returns to the first page.
 */
export function useAuditFilters<
  S extends UrlStateShape & { from: typeof dayParam; to: typeof dayParam },
>(shape: S) {
  const [filters, setUrlState] = useUrlState(shape);
  const pagination = useCursorPagination({ defaultSort: '-occurredAt' });
  const setFilters = (update: UrlStateUpdate<S>) => {
    setUrlState(update);
    pagination.reset();
  };
  const from = filters.from;
  const to = filters.to;
  return { filters, setFilters, pagination, rangeInvalid: isRangeInvalid(from, to) };
}
