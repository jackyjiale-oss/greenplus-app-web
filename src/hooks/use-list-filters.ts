import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { type UrlStateShape, type UrlStateUpdate, useUrlState } from '@/hooks/use-url-state';

/**
 * The URL filters of a list and its cursor paging. Every filter change goes through `setFilters`, which
 * returns to the first page.
 */
export function useListFilters<S extends UrlStateShape>(shape: S, defaultSort: string) {
  const [filters, setUrlState] = useUrlState(shape);
  const pagination = useCursorPagination({ defaultSort });
  const setFilters = (update: UrlStateUpdate<S>) => {
    setUrlState(update);
    pagination.reset();
  };
  return { filters, setFilters, pagination };
}
