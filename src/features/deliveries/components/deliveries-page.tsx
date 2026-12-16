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
import { Can, useAuth } from '@/core/auth';
import { notify } from '@/core/notify';
import { useListFilters } from '@/hooks/use-list-filters';
import { formatDateTime, formatNumber } from '@/lib/format';

import { deliveriesQueryOptions, useRetryDelivery } from '../api/deliveries';
import { DELIVERY_CHANNELS, DELIVERY_STATUSES } from '../constants';
import type { Delivery } from '../types';
import { DeliveryStatusBadge } from './delivery-status-badge';

/** Filters in the URL. An unknown status or channel parses to `undefined`, which is "All". */
const urlShape = {
  status: z.enum(DELIVERY_STATUSES).optional(),
  channel: z.enum(DELIVERY_CHANNELS).optional(),
  typeCode: z.string().optional(),
  recipientUserId: z.string().optional(),
} satisfies Record<string, z.ZodType>;

const column = createDataTableColumnHelper<Delivery>();
const getRowId = (row: Delivery) => row.id;

/** The notification deliveries, filterable, with a retry for the dead letters. */
export function DeliveriesPage() {
  const { t } = useTranslation('deliveries');
  const { hasPermission } = useAuth();
  const canViewUsers = hasPermission('auth.user.view');
  const { filters, setFilters, pagination } = useListFilters(urlShape, '-createdAt');
  const { status, channel, typeCode, recipientUserId } = filters;
  const retry = useRetryDelivery();
  const retryingId = retry.isPending ? retry.variables : undefined;

  const query = useQuery(
    deliveriesQueryOptions({
      ...pagination.params,
      ...(status ? { status } : {}),
      ...(channel ? { channel } : {}),
      ...(typeCode ? { typeCode } : {}),
      ...(recipientUserId ? { recipientUserId } : {}),
    }),
  );

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'created',
          header: t('columns.created'),
          cell: ({ row }) => formatDateTime(row.original.createdAt),
        }),
        column.display({
          id: 'type',
          header: t('columns.type'),
          cell: ({ row }) => row.original.typeCode,
        }),
        column.display({
          id: 'recipient',
          header: t('columns.recipient'),
          cell: ({ row }) => {
            const id = row.original.recipientUserId;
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
          id: 'channel',
          header: t('columns.channel'),
          cell: ({ row }) => {
            const known = z.enum(DELIVERY_CHANNELS).safeParse(row.original.channel);
            return known.success ? t(`channel.${known.data}`) : row.original.channel;
          },
        }),
        column.display({
          id: 'destination',
          header: t('columns.destination'),
          cell: ({ row }) => row.original.destination ?? t('channel.InApp'),
        }),
        column.display({
          id: 'status',
          header: t('columns.status'),
          cell: ({ row }) => <DeliveryStatusBadge status={row.original.status} />,
        }),
        column.display({
          id: 'attempts',
          header: t('columns.attempts'),
          cell: ({ row }) => formatNumber(row.original.attemptCount),
        }),
        column.display({
          id: 'nextAttempt',
          header: t('columns.nextAttempt'),
          cell: ({ row }) =>
            row.original.nextAttemptAt ? formatDateTime(row.original.nextAttemptAt) : t('none'),
        }),
        column.display({
          id: 'lastError',
          header: t('columns.lastError'),
          cell: ({ row }) => {
            const { lastError } = row.original;
            return lastError ? (
              <span className="block max-w-xs truncate" title={lastError}>
                {lastError}
              </span>
            ) : (
              t('none')
            );
          },
        }),
        column.display({
          id: 'sent',
          header: t('columns.sent'),
          cell: ({ row }) =>
            row.original.sentAt ? formatDateTime(row.original.sentAt) : t('none'),
        }),
        column.display({
          id: 'actions',
          header: t('columns.actions'),
          cell: ({ row }) => {
            const { id } = row.original;
            return row.original.status === 'DeadLettered' ? (
              <Can permission="notifications.delivery.retry">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={retryingId === id}
                  onClick={() => {
                    retry.mutate(id, {
                      onSuccess: () => {
                        notify.success(t('retry.queued'));
                      },
                    });
                  }}
                >
                  {t('retry.action')}
                </Button>
              </Can>
            ) : null;
          },
        }),
      ]),
    // `retry.mutate` is stable; `retry` itself changes with every state of the mutation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, canViewUsers, retryingId, retry.mutate],
  );

  return (
    <div className="grid gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <div className="flex flex-wrap gap-4">
        <AllSelect
          id="delivery-status"
          label={t('filters.status')}
          value={status}
          options={DELIVERY_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
          onChange={(next) => {
            setFilters({ status: next === null ? null : z.enum(DELIVERY_STATUSES).parse(next) });
          }}
        />
        <AllSelect
          id="delivery-channel"
          label={t('filters.channel')}
          value={channel}
          options={DELIVERY_CHANNELS.map((value) => ({ value, label: t(`channel.${value}`) }))}
          onChange={(next) => {
            setFilters({ channel: next === null ? null : z.enum(DELIVERY_CHANNELS).parse(next) });
          }}
        />
        <TextFilter
          id="delivery-type-code"
          label={t('filters.typeCode')}
          value={typeCode}
          onCommit={(next) => {
            setFilters({ typeCode: next });
          }}
        />
        <TextFilter
          id="delivery-recipient"
          label={t('filters.recipient')}
          value={recipientUserId}
          onCommit={(next) => {
            setFilters({ recipientUserId: next });
          }}
        />
      </div>
      {query.data === undefined && query.isError ? (
        <ListErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
          onClear={pagination.clear}
        />
      ) : (
        <CursorTable
          label={t('label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
          empty={t('empty')}
        />
      )}
    </div>
  );
}
