import type { ColumnDef, RowData } from '@tanstack/react-table';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { PAGE_SIZE_OPTIONS } from '@/config/constants';
import type { CursorPage } from '@/core/api';
import type { CursorPagination } from '@/hooks/use-cursor-pagination';
import { cn } from '@/lib/cn';

import { Button } from './button';
import { DataTable, type DataTableFeatures } from './data-table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

export interface CursorTableProps<TData extends RowData> {
  columns: ColumnDef<DataTableFeatures, TData>[];
  /** The current page. `undefined` (nothing fetched yet) shows the table skeleton. */
  page: CursorPage<TData> | undefined;
  /** What `useCursorPagination()` returned. */
  pagination: CursorPagination;
  /** True while a request is in flight; the table is marked busy and its rows dimmed. */
  isFetching?: boolean;
  /** Accessible name of the table region. */
  label: string;
  /** Shown when the page has no rows. Default: DataTable's empty state. */
  empty?: ReactNode;
  getRowId?: (row: TData) => string;
}

/**
 * A DataTable with Previous/Next paging over the API's cursor pages, for every list in the portals.
 * The caller fetches with `pagination.params` in the query key and should set
 * `placeholderData: keepPreviousData`: the previous page then stays on screen (dimmed, `aria-busy`)
 * while the next one loads, and the pager and keyboard focus survive. Lists still sit inside
 * `QueryState` / `AsyncBoundary` at the page level. Define `columns` outside render.
 *
 * While `isFetching` the pager buttons are `aria-disabled` (kept focusable, so focus is not dropped) and do nothing.
 * Focus stays on the pressed button; when that button becomes disabled (the first or last page), focus
 * moves to the table region instead of falling to the page.
 */
export function CursorTable<TData extends RowData>({
  columns,
  page,
  pagination,
  isFetching = false,
  label,
  empty,
  getRowId,
}: CursorTableProps<TData>) {
  const { t } = useTranslation();
  const labelId = useId();
  const regionRef = useRef<HTMLElement>(null);
  const focusPending = useRef(false);

  // After the page the user asked for has arrived, keep focus out of the void. A request that ends without
  // a new page (an error) forgets the pending move, so it can never steal focus later.
  const pageSeen = useRef(page);
  useEffect(() => {
    const pageChanged = pageSeen.current !== page;
    pageSeen.current = page;
    if (!focusPending.current || isFetching) return;
    focusPending.current = false;
    if (!pageChanged) return;
    const active = document.activeElement;
    if (
      !active ||
      active === document.body ||
      (active instanceof HTMLButtonElement && active.disabled)
    ) {
      regionRef.current?.focus();
    }
  }, [page, isFetching]);
  useEffect(
    () => () => {
      focusPending.current = false;
    },
    [],
  );

  const goTo = (cursor: string | null) => {
    if (isFetching) return;
    focusPending.current = true;
    pagination.goTo(cursor);
  };

  const pageSize = pagination.params.pageSize;
  // The select renders blank for a value it has no item for (e.g. a URL-driven ?pageSize=25).
  const sizes = [...new Set([...PAGE_SIZE_OPTIONS, pageSize])].sort((a, b) => a - b);

  return (
    <section
      ref={regionRef}
      tabIndex={-1}
      aria-label={label}
      aria-busy={isFetching}
      className="grid gap-3 outline-none"
    >
      <div className={cn(isFetching && 'opacity-60 transition-opacity')}>
        <DataTable
          caption={label}
          columns={columns}
          data={page?.items}
          isLoading={page === undefined}
          empty={empty}
          getRowId={getRowId}
        />
      </div>
      {page ? (
        <nav
          aria-label={t('pagination.label')}
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          {page.totalCount === null ? (
            <span />
          ) : (
            <p className="text-muted-foreground">
              {t('pagination.total', { count: page.totalCount })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span id={labelId} className="text-muted-foreground">
                {t('pagination.rowsPerPage')}
              </span>
              <Select
                value={String(pageSize)}
                onValueChange={(value) => {
                  pagination.setPageSize(Number(value));
                }}
              >
                <SelectTrigger size="sm" aria-labelledby={labelId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sizes.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page.previousCursor === null}
                aria-disabled={isFetching || page.previousCursor === null}
                className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
                onClick={() => {
                  goTo(page.previousCursor);
                }}
              >
                <ChevronLeft aria-hidden="true" />
                {t('pagination.previous')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page.nextCursor === null}
                aria-disabled={isFetching || page.nextCursor === null}
                className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
                onClick={() => {
                  goTo(page.nextCursor);
                }}
              >
                {t('pagination.next')}
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        </nav>
      ) : null}
    </section>
  );
}
