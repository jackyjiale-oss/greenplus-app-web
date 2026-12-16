import { useCallback, useMemo } from 'react';
import { z } from 'zod';

import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/config/constants';

import { useUrlState } from './use-url-state';

const isPageSize = (size: number) => (PAGE_SIZE_OPTIONS as readonly number[]).includes(size);

const CURSOR_SHAPE = {
  cursor: z.string().optional(),
  pageSize: z.coerce.number().int().refine(isPageSize).default(DEFAULT_PAGE_SIZE),
  sort: z.string().optional(),
};

/**
 * The URL keys this hook owns. Several lists on one page (tabs) share them, so whatever switches between
 * the lists drops them all (`EntityTabs`' `resetListParams`).
 */
export const CURSOR_PAGINATION_KEYS = [
  'cursor',
  'pageSize',
  'sort',
] as const satisfies readonly (keyof typeof CURSOR_SHAPE)[];

/** The query parameters of an API list call, ready to spread into a generated client call. */
export interface CursorParams {
  pageSize: number;
  cursor?: string;
  sort?: string;
  includeTotalCount: true;
}

export interface UseCursorPaginationOptions {
  /** The API sort string used when the URL has none, e.g. `"name"` or `"-createdAt"`. */
  defaultSort?: string;
}

/**
 * Cursor paging for the API's lists, synced with `?cursor=&pageSize=&sort=`. `goTo` pushes history, so the
 * browser Back button walks back through the pages. A cursor or sort in a stale link can make the API answer
 * 400: a list whose query fails that way should offer `clear()` in its error state (`ListErrorState`). Changing
 * the page size or sort, or calling `reset`, drops the cursor. `params` is memoised, so it can sit in a query key.
 */
export function useCursorPagination({ defaultSort }: UseCursorPaginationOptions = {}) {
  const [state, setState] = useUrlState(CURSOR_SHAPE);
  const sort = state.sort ?? defaultSort;

  const params = useMemo<CursorParams>(
    () => ({
      pageSize: state.pageSize,
      ...(state.cursor === undefined ? {} : { cursor: state.cursor }),
      ...(sort === undefined ? {} : { sort }),
      includeTotalCount: true,
    }),
    [state.pageSize, state.cursor, sort],
  );

  const goTo = useCallback(
    (cursor: string | null) => {
      setState({ cursor }, { replace: false });
    },
    [setState],
  );

  const setPageSize = useCallback(
    (size: number) => {
      setState({ pageSize: size, cursor: null }, { replace: false });
    },
    [setState],
  );

  const setSort = useCallback(
    (next: string | undefined) => {
      // Choosing the default sort again removes the parameter; the default applies either way.
      setState({ sort: next ?? null, cursor: null }, { replace: false });
    },
    [setState],
  );

  /** Back to the first page; call it when filters or search change. */
  const reset = useCallback(() => {
    setState({ cursor: null });
  }, [setState]);

  /** Back to the first page with the default sort: the way out of a link whose cursor or sort the API refuses. */
  const clear = useCallback(() => {
    setState({ cursor: null, sort: null });
  }, [setState]);

  return { params, goTo, setPageSize, setSort, reset, clear };
}

export type CursorPagination = ReturnType<typeof useCursorPagination>;
