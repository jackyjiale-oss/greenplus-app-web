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
import { StatusBadge } from '@/components/ui/status-badge';
import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDateTime } from '@/lib/format';

import { signInsQueryOptions } from '../api/sign-ins';
import { AUTH_EVENT_TYPES } from '../constants';
import type { SignInEntry } from '../types';
import { DateRangeFilter } from './date-range-filter';
import { TextFilter } from './text-filter';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Filters in the URL. An unknown event, result or date parses to `undefined`, which is "All" or unset. */
const urlShape = {
  userId: z.string().optional(),
  eventType: z.enum(AUTH_EVENT_TYPES).optional(),
  succeeded: z.enum(['true', 'false']).optional(),
  from: day.optional(),
  to: day.optional(),
} satisfies Record<string, z.ZodType>;

const ALL = 'all';
const RESULT_TONE = { succeeded: 'success', failed: 'danger' } as const;

const column = createDataTableColumnHelper<SignInEntry>();
const getRowId = (row: SignInEntry) => row.id;

/** The sign-in log: the security events of the auth audit log, filterable, with each entry's details on demand. */
export function SignInsPage() {
  const { t } = useTranslation('audit');
  const { hasPermission } = useAuth();
  const canViewUsers = hasPermission('auth.user.view');
  const [filters, setUrlState] = useUrlState(urlShape);
  const { userId, eventType, succeeded, from, to } = filters;
  const pagination = useCursorPagination({ defaultSort: '-occurredAt' });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  /** A change of any filter returns to the first page. */
  const setFilters = (update: Parameters<typeof setUrlState>[0]) => {
    setUrlState(update);
    pagination.reset();
  };

  // To before From: nothing is requested, and the message shows next to To.
  const rangeInvalid = from !== undefined && to !== undefined && to < from;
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
                      setExpanded((current) => {
                        const next = new Set(current);
                        if (!next.delete(id)) next.add(id);
                        return next;
                      });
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
    [t, canViewUsers, expanded],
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
        <div className="grid min-w-56 gap-2">
          <Label htmlFor="sign-in-event">{t('filters.event')}</Label>
          <Select
            value={eventType ?? ALL}
            onValueChange={(next) => {
              setFilters({ eventType: next === ALL ? null : z.enum(AUTH_EVENT_TYPES).parse(next) });
            }}
          >
            <SelectTrigger id="sign-in-event" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
              {AUTH_EVENT_TYPES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="sign-in-result">{t('filters.result')}</Label>
          <Select
            value={succeeded ?? ALL}
            onValueChange={(next) => {
              setFilters({
                succeeded: next === ALL ? null : z.enum(['true', 'false']).parse(next),
              });
            }}
          >
            <SelectTrigger id="sign-in-result" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
              <SelectItem value="true">{t('result.succeeded')}</SelectItem>
              <SelectItem value="false">{t('result.failed')}</SelectItem>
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
