import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { z } from 'zod';

import { ListErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDateTime } from '@/lib/format';

import { auditTrailsQueryOptions } from '../api/trails';
import { ENTITY_CHANGE_ACTIONS } from '../constants';
import { entityChangeActionSchema } from '../schemas/trail';
import type { AuditTrailEntry } from '../types';
import { ChangesTable } from './changes-table';
import { DateRangeFilter } from './date-range-filter';
import { TextFilter } from './text-filter';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Filters in the URL. An unknown action or date parses to `undefined`, which is "All" or unset. */
const urlShape = {
  module: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  userId: z.string().optional(),
  action: entityChangeActionSchema.optional(),
  from: day.optional(),
  to: day.optional(),
} satisfies Record<string, z.ZodType>;

const ALL = 'all';

const column = createDataTableColumnHelper<AuditTrailEntry>();
const getRowId = (row: AuditTrailEntry) => row.id;

/** The audit trail: who changed what, filterable, with each entry's field changes one click away. */
export function AuditTrailsPage() {
  const { t } = useTranslation('audit');
  const { hasPermission } = useAuth();
  const canViewUsers = hasPermission('auth.user.view');
  const [filters, setUrlState] = useUrlState(urlShape);
  const { module, entityType, entityId, userId, action, from, to } = filters;
  const pagination = useCursorPagination({ defaultSort: '-occurredAt' });
  // The ids of the rows whose changes are open. Kept here, not in the query, so paging a row's neighbour
  // open or closed neither refetches nor closes it.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  /** A change of any filter returns to the first page. */
  const setFilters = (update: Parameters<typeof setUrlState>[0]) => {
    setUrlState(update);
    pagination.reset();
  };

  // To before From: nothing is requested, and the message shows next to To.
  const rangeInvalid = from !== undefined && to !== undefined && to < from;
  const query = useQuery({
    ...auditTrailsQueryOptions({
      ...pagination.params,
      ...(module ? { module } : {}),
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
      ...(userId ? { userId } : {}),
      ...(action ? { action } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    }),
    enabled: !rangeInvalid,
  });

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'when',
          header: t('trails.columns.when'),
          cell: ({ row }) => formatDateTime(row.original.occurredAt),
        }),
        column.display({
          id: 'module',
          header: t('trails.columns.module'),
          cell: ({ row }) => row.original.module,
        }),
        column.display({
          id: 'entity',
          header: t('trails.columns.entity'),
          cell: ({ row }) => (
            <div className="grid">
              <span className="font-medium">{row.original.entityType}</span>
              <span className="text-xs text-muted-foreground">{row.original.entityId}</span>
            </div>
          ),
        }),
        column.display({
          id: 'action',
          header: t('trails.columns.action'),
          cell: ({ row }) => {
            const known = entityChangeActionSchema.safeParse(row.original.action);
            return known.success ? t(`actions.${known.data}`) : row.original.action;
          },
        }),
        column.display({
          id: 'user',
          header: t('trails.columns.user'),
          cell: ({ row }) => {
            const id = row.original.userId;
            if (!id) return t('trails.noUser');
            return canViewUsers ? (
              <Link to={paths.console.user(id)} className="underline-offset-4 hover:underline">
                {id}
              </Link>
            ) : (
              id
            );
          },
        }),
        column.display({
          id: 'changes',
          header: t('trails.columns.changes'),
          cell: ({ row }) => {
            const { id, changes } = row.original;
            const open = expanded.has(id);
            return (
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{t('trails.fields', { count: Object.keys(changes).length })}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-expanded={open}
                    onClick={() => {
                      setExpanded((current) => {
                        const next = new Set(current);
                        if (!next.delete(id)) next.add(id);
                        return next;
                      });
                    }}
                  >
                    {open ? t('trails.hideChanges') : t('trails.showChanges')}
                  </Button>
                </div>
                {open ? <ChangesTable changes={changes} /> : null}
              </div>
            );
          },
        }),
      ]),
    [t, canViewUsers, expanded],
  );

  return (
    <div className="grid gap-6">
      <PageHeader title={t('trails.title')} description={t('trails.description')} />
      <div className="flex flex-wrap gap-4">
        <TextFilter
          id="trail-module"
          label={t('filters.module')}
          value={module}
          onCommit={(next) => {
            setFilters({ module: next });
          }}
        />
        <TextFilter
          id="trail-entity-type"
          label={t('filters.entityType')}
          value={entityType}
          onCommit={(next) => {
            setFilters({ entityType: next });
          }}
        />
        <TextFilter
          id="trail-entity-id"
          label={t('filters.entityId')}
          value={entityId}
          onCommit={(next) => {
            setFilters({ entityId: next });
          }}
        />
        <TextFilter
          id="trail-user-id"
          label={t('filters.userId')}
          value={userId}
          onCommit={(next) => {
            setFilters({ userId: next });
          }}
        />
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="trail-action">{t('filters.action')}</Label>
          <Select
            value={action ?? ALL}
            onValueChange={(next) => {
              setFilters({ action: next === ALL ? null : entityChangeActionSchema.parse(next) });
            }}
          >
            <SelectTrigger id="trail-action" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
              {ENTITY_CHANGE_ACTIONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`actions.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DateRangeFilter from={from} to={to} invalid={rangeInvalid} onChange={setFilters} />
      </div>
      {rangeInvalid ? null : query.data === undefined && query.isError ? (
        <ListErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
          onClear={pagination.clear}
        />
      ) : (
        <CursorTable
          label={t('trails.label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
          empty={t('trails.empty')}
        />
      )}
    </div>
  );
}
