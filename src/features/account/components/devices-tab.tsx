import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { TrustedDeviceResponse } from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { forgetTrustedDevice } from '@/core/auth';
import { notify, useConfirm } from '@/core/notify';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { formatDateTime, formatRelative } from '@/lib/format';

import { DeviceCell } from './device-cell';
import { ListError } from './list-error';
import { trustedDevicesQueryOptions, useRevokeTrustedDevice } from '../api/sessions';

const column = createDataTableColumnHelper<TrustedDeviceResponse>();
const getRowId = (row: TrustedDeviceResponse) => row.id;

/**
 * The browsers that skip MFA (`GET /auth/trusted-devices`). The browser cannot tell which row is its own, so
 * forgetting any device also forgets this browser's stored trusted-device token: its next sign-in asks for a
 * code. The confirmation says so. The list shares `?cursor=` with the Sessions tab; `AccountPage` drops it
 * when the tab changes.
 */
export function DevicesTab() {
  const { t } = useTranslation('account');
  const confirm = useConfirm();
  const pagination = useCursorPagination();
  const query = useQuery(trustedDevicesQueryOptions(pagination.params));
  const revoke = useRevokeTrustedDevice();

  const forget = useCallback(
    async (device: TrustedDeviceResponse) => {
      const ok = await confirm({
        title: t('devices.forget.title'),
        description: t('devices.forget.description'),
        confirmLabel: t('devices.forget.confirm'),
        destructive: true,
      });
      if (!ok) return;
      revoke.mutate(device.id, {
        onSuccess: () => {
          forgetTrustedDevice();
          notify.success(t('devices.forget.done'));
        },
      });
    },
    [confirm, revoke, t],
  );

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'device',
          header: t('devices.columns.device'),
          cell: ({ row }) => (
            <DeviceCell name={row.original.deviceName} userAgent={row.original.userAgent} />
          ),
        }),
        column.display({
          id: 'lastUsed',
          header: t('devices.columns.lastUsed'),
          cell: ({ row }) =>
            row.original.lastUsedAt ? (
              <span title={formatDateTime(row.original.lastUsedAt)}>
                {formatRelative(row.original.lastUsedAt)}
              </span>
            ) : (
              t('devices.neverUsed')
            ),
        }),
        column.display({
          id: 'expires',
          header: t('devices.columns.expires'),
          cell: ({ row }) => formatDateTime(row.original.expiresAt),
        }),
        column.display({
          id: 'actions',
          header: () => <span className="sr-only">{t('devices.forget.button')}</span>,
          cell: ({ row }) => (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t('devices.forget.label', { name: row.original.deviceName })}
              onClick={() => {
                void forget(row.original);
              }}
            >
              {t('devices.forget.button')}
            </Button>
          ),
        }),
      ]),
    [t, forget],
  );

  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">{t('devices.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('devices.description')}</p>
      </div>
      {query.data === undefined && query.isError ? (
        <ListError
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
          onReset={pagination.reset}
        />
      ) : (
        <CursorTable
          label={t('devices.label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
        />
      )}
    </section>
  );
}
