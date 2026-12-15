import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { SessionResponse } from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/core/auth';
import { notify, useConfirm } from '@/core/notify';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { formatDateTime, formatRelative } from '@/lib/format';

import { DeviceCell } from './device-cell';
import { ListError } from './list-error';
import { sessionsQueryOptions, useLogoutAll, useRevokeSession } from '../api/sessions';

const column = createDataTableColumnHelper<SessionResponse>();
const getRowId = (row: SessionResponse) => row.id;

/**
 * The user's active sessions (`GET /auth/sessions`), with Revoke on every session but the current one and
 * "Sign out everywhere". Revoking the current session is just signing out, so it is not offered per row.
 * The list shares `?cursor=` with the Devices tab; `AccountPage` drops it when the tab changes.
 */
export function SessionsTab({ signOutTo }: { signOutTo: string }) {
  const { t } = useTranslation('account');
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const pagination = useCursorPagination();
  const query = useQuery(sessionsQueryOptions(pagination.params));
  const revoke = useRevokeSession();
  const logoutAll = useLogoutAll();

  const revokeOne = useCallback(
    async (session: SessionResponse) => {
      const ok = await confirm({
        title: t('sessions.revoke.title'),
        description: t('sessions.revoke.description'),
        confirmLabel: t('sessions.revoke.confirm'),
        destructive: true,
      });
      if (!ok) return;
      revoke.mutate(session.id, {
        onSuccess: () => {
          notify.success(t('sessions.revoke.done'));
        },
      });
    },
    [confirm, revoke, t],
  );

  const signOutEverywhere = async () => {
    const ok = await confirm({
      title: t('sessions.signOutAll.title'),
      description: t('sessions.signOutAll.description'),
      confirmLabel: t('sessions.signOutAll.confirm'),
      destructive: true,
    });
    if (!ok) return;
    logoutAll.mutate(undefined, {
      onSuccess: () => {
        // Every session is over, so the sign-out request answers 401; `logout()` tolerates that and still
        // ends the local session as `signed-out`.
        void logout().then(() => navigate(signOutTo, { replace: true }));
      },
    });
  };

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'device',
          header: t('sessions.columns.device'),
          cell: ({ row }) => (
            <div className="flex flex-wrap items-start gap-2">
              <DeviceCell name={row.original.deviceName} userAgent={row.original.userAgent} />
              {row.original.isCurrent ? (
                <StatusBadge
                  status="current"
                  tone={{ current: 'success' }}
                  label={t('sessions.current')}
                />
              ) : null}
            </div>
          ),
        }),
        column.display({
          id: 'ip',
          header: t('sessions.columns.ip'),
          cell: ({ row }) => row.original.ipAddress ?? t('list.unknown'),
        }),
        column.display({
          id: 'lastSeen',
          header: t('sessions.columns.lastSeen'),
          cell: ({ row }) => (
            <span title={formatDateTime(row.original.lastSeenAt)}>
              {formatRelative(row.original.lastSeenAt)}
            </span>
          ),
        }),
        column.display({
          id: 'expires',
          header: t('sessions.columns.expires'),
          cell: ({ row }) => formatDateTime(row.original.expiresAt),
        }),
        column.display({
          id: 'actions',
          header: () => <span className="sr-only">{t('sessions.revoke.button')}</span>,
          cell: ({ row }) =>
            row.original.isCurrent ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t('sessions.revoke.label', { name: row.original.deviceName })}
                onClick={() => {
                  void revokeOne(row.original);
                }}
              >
                {t('sessions.revoke.button')}
              </Button>
            ),
        }),
      ]),
    [t, revokeOne],
  );

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-lg font-semibold">{t('sessions.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('sessions.description')}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={logoutAll.isPending}
          onClick={() => {
            void signOutEverywhere();
          }}
        >
          {t('sessions.signOutAll.button')}
        </Button>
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
          label={t('sessions.label')}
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
