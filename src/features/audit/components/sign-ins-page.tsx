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
import { StatusBadge } from '@/components/ui/status-badge';
import { TextFilter } from '@/components/ui/text-filter';
import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';
import { formatDateTime } from '@/lib/format';

import { signInsQueryOptions } from '../api/sign-ins';
import { AUTH_EVENT_TYPES } from '../constants';
import { useAuditFilters } from '../hooks/use-audit-filters';
import { useExpandedRows } from '../hooks/use-expanded-rows';
import { dayParam } from '../lib/date-range';
import type { SignInEntry } from '../types';
import { DateRangeFilter } from './date-range-filter';

/** Filters in the URL. An unknown event, result or date parses to `undefined`, which is "All" or unset. */
const urlShape = {
  userId: z.string().optional(),
  eventType: z.enum(AUTH_EVENT_TYPES).optional(),
  succeeded: z.enum(['true', 'false']).optional(),
  from: dayParam,
  to: dayParam,
} satisfies Record<string, z.ZodType>;

const RESULT_TONE = { succeeded: 'success', failed: 'danger' } as const;

const column = createDataTableColumnHelper<SignInEntry>();
const getRowId = (row: SignInEntry) => row.id;

/** The sign-in log: the security events of the auth audit log, filterable, with each entry's details on demand. */
export function SignInsPage() {
  const { t } = useTranslation('audit');
  const { hasPermission } = useAuth();
  const canViewUsers = hasPermission('auth.user.view');
  const { filters, setFilters, pagination, rangeInvalid } = useAuditFilters(urlShape);
  const { userId, eventType, succeeded, from, to } = filters;
  const { expanded, toggle } = useExpandedRows();

  const query = useQuery({
    ...signInsQueryOptions({
      ...pagination.params,
      ...(userId ? { userId } : {}),
      ...(eventType ? { eventType } : {}),
      ...(succeeded ? { succeeded: succeeded === 'true' } : {}),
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
          header: t('signIns.columns.when'),
          cell: ({ row }) => formatDateTime(row.original.occurredAt),
        }),
        column.display({
          id: 'event',
          header: t('signIns.columns.event'),
          cell: ({ row }) => row.original.eventType,
        }),
        column.display({
          id: 'result',
          header: t('signIns.columns.result'),
          cell: ({ row }) => {
            const status = row.original.succeeded ? 'succeeded' : 'failed';
            return <StatusBadge status={status} tone={RESULT_TONE} label={t(`result.${status}`)} />;
          },
        }),
        column.display({
          id: 'user',
          header: t('signIns.columns.user'),
          cell: ({ row }) => {
            const { userId: id, attemptedIdentifier } = row.original;
            if (!id) return attemptedIdentifier ?? t('signIns.noUser');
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
          id: 'ip',
          header: t('signIns.columns.ip'),
          cell: ({ row }) => row.original.ipAddress ?? t('signIns.none'),
        }),
        column.display({
          id: 'reason',
          header: t('signIns.columns.reason'),
          cell: ({ row }) => row.original.failureReason ?? t('signIns.none'),
        }),
        column.display({
          id: 'details',
          header: t('signIns.columns.details'),
          cell: ({ row }) => {
            const { id, details, userAgent } = row.original;
            const open = expanded.has(id);
            return (
              <div className="grid gap-2">
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-expanded={open}
                    onClick={() => {
                      toggle(id);
                    }}
                  >
                    {open ? t('signIns.hideDetails') : t('signIns.showDetails')}
                  </Button>
                </div>
                {open ? (
                  <dl className="grid gap-1 text-sm">
                    <dt className="font-medium">{t('signIns.detailsLabel')}</dt>
                    <dd className="break-all">{details ?? t('signIns.none')}</dd>
                    <dt className="font-medium">{t('signIns.userAgent')}</dt>
                    <dd className="break-all">{userAgent ?? t('signIns.none')}</dd>
                  </dl>
                ) : null}
              </div>
            );
          },
        }),
      ]),
    [t, canViewUsers, expanded, toggle],
  );

  return (
    <div className="grid gap-6">
      <PageHeader title={t('signIns.title')} description={t('signIns.description')} />
      <div className="flex flex-wrap gap-4">
        <TextFilter
          id="sign-in-user-id"
          label={t('filters.userId')}
          value={userId}
          onCommit={(next) => {
            setFilters({ userId: next });
          }}
        />
        <AllSelect
          id="sign-in-event"
          label={t('filters.event')}
          className="min-w-56"
          value={eventType}
          options={AUTH_EVENT_TYPES.map((value) => ({ value, label: value }))}
          onChange={(next) => {
            setFilters({ eventType: next === null ? null : z.enum(AUTH_EVENT_TYPES).parse(next) });
          }}
        />
        <AllSelect
          id="sign-in-result"
          label={t('filters.result')}
          value={succeeded}
          options={[
            { value: 'true', label: t('result.succeeded') },
            { value: 'false', label: t('result.failed') },
          ]}
          onChange={(next) => {
            setFilters({ succeeded: next === null ? null : z.enum(['true', 'false']).parse(next) });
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
          label={t('signIns.label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
          empty={t('signIns.empty')}
        />
      )}
    </div>
  );
}
