import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { z } from 'zod';

import { ListErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { AllSelect } from '@/components/ui/all-select';
import { Button } from '@/components/ui/button';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { TextFilter } from '@/components/ui/text-filter';
import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';
import { formatDateTime } from '@/lib/format';

import { auditTrailsQueryOptions } from '../api/trails';
import { ENTITY_CHANGE_ACTIONS } from '../constants';
import { useAuditFilters } from '../hooks/use-audit-filters';
import { useExpandedRows } from '../hooks/use-expanded-rows';
import { dayParam } from '../lib/date-range';
import { entityChangeActionSchema } from '../schemas/trail';
import type { AuditTrailEntry } from '../types';
import { ChangesTable } from './changes-table';
import { DateRangeFilter } from './date-range-filter';

/** Filters in the URL. An unknown action or date parses to `undefined`, which is "All" or unset. */
const urlShape = {
  module: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  userId: z.string().optional(),
  action: entityChangeActionSchema.optional(),
  from: dayParam,
  to: dayParam,
} satisfies Record<string, z.ZodType>;

const column = createDataTableColumnHelper<AuditTrailEntry>();
const getRowId = (row: AuditTrailEntry) => row.id;

/** The audit trail: who changed what, filterable, with each entry's field changes one click away. */
export function AuditTrailsPage() {
  const { t } = useTranslation('audit');
  const { hasPermission } = useAuth();
  const canViewUsers = hasPermission('auth.user.view');
  const { filters, setFilters, pagination, rangeInvalid } = useAuditFilters(urlShape);
  const { module, entityType, entityId, userId, action, from, to } = filters;
  const { expanded, toggle } = useExpandedRows();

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
                      toggle(id);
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
    [t, canViewUsers, expanded, toggle],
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
        <AllSelect
          id="trail-action"
          label={t('filters.action')}
          value={action}
          options={ENTITY_CHANGE_ACTIONS.map((value) => ({ value, label: t(`actions.${value}`) }))}
          onChange={(next) => {
            setFilters({ action: next === null ? null : entityChangeActionSchema.parse(next) });
          }}
        />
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
