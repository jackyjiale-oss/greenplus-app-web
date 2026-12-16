import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, QueryState, TableSkeleton } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { Can, useAuth } from '@/core/auth';
import { notify } from '@/core/notify';
import { type CompanyApp, companyAppsQueryOptions } from '@/features/company-devices';
import { formatDate } from '@/lib/format';

import { useSubscriptionStatus } from '../api/subscriptions';
import type { CompanyDetail } from '../types';
import { SubscriptionDialog } from './subscription-dialog';

const column = createDataTableColumnHelper<CompanyApp>();
const getRowId = (row: CompanyApp) => row.id;
const STATUS_TONE = { Active: 'success', Disabled: 'danger' } as const;

/** Edit, and Disable or Enable, for one subscription. */
function SubscriptionActions({
  company,
  subscription,
}: {
  company: CompanyDetail;
  subscription: CompanyApp;
}) {
  const { t } = useTranslation('companies');
  const status = useSubscriptionStatus(company.id, subscription.id);
  const [editing, setEditing] = useState(false);
  const [disabling, setDisabling] = useState(false);

  const enable = async () => {
    try {
      await status.enable();
      notify.success(t('apps.done.enable'));
    } catch {
      // The global mutation handler has shown the error.
    }
  };

  return (
    <div className="flex justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={t('apps.editNamed', { name: subscription.appName })}
        onClick={() => {
          setEditing(true);
        }}
      >
        {t('apps.edit')}
      </Button>
      {subscription.status === 'Active' ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t('apps.disableNamed', { name: subscription.appName })}
          onClick={() => {
            setDisabling(true);
          }}
        >
          {t('apps.disable')}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={status.isPending}
          aria-label={t('apps.enableNamed', { name: subscription.appName })}
          onClick={() => {
            void enable();
          }}
        >
          {t('apps.enable')}
        </Button>
      )}
      <SubscriptionDialog
        companyId={company.id}
        company={company}
        companyAppId={subscription.id}
        open={editing}
        onOpenChange={setEditing}
      />
      <ReasonDialog
        open={disabling}
        onOpenChange={setDisabling}
        title={t('apps.disableDialog.title')}
        description={t('apps.disableDialog.description')}
        confirmLabel={t('apps.disableDialog.confirm')}
        onConfirm={async (reason) => {
          await status.disable(reason);
          notify.success(t('apps.done.disable'));
        }}
      />
    </div>
  );
}

/** The company's subscriptions, with Subscribe, Edit and Disable or Enable for those who may manage them. */
export function CompanyAppsTab({ company }: { company: CompanyDetail }) {
  const { t } = useTranslation('companies');
  const { hasPermission } = useAuth();
  const canManage = hasPermission('cloudverify.subscription.manage');
  const [subscribing, setSubscribing] = useState(false);
  const query = useQuery(companyAppsQueryOptions(company.id));

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'app',
          header: t('apps.columns.app'),
          cell: ({ row }) => (
            <div className="grid">
              <span className="font-medium">{row.original.appName}</span>
              <span className="text-xs text-muted-foreground">{row.original.appCode}</span>
            </div>
          ),
        }),
        column.display({
          id: 'database',
          header: t('apps.columns.database'),
          cell: ({ row }) => row.original.databaseCode,
        }),
        column.display({
          id: 'validFrom',
          header: t('apps.columns.validFrom'),
          cell: ({ row }) => formatDate(row.original.startDate),
        }),
        column.display({
          id: 'validTo',
          header: t('apps.columns.validTo'),
          cell: ({ row }) =>
            row.original.expiryDate ? formatDate(row.original.expiryDate) : t('apps.noEndDate'),
        }),
        column.display({
          id: 'seats',
          header: t('apps.columns.seats'),
          cell: ({ row }) =>
            t('apps.seats', {
              used: row.original.seatsUsed,
              max: row.original.maxUsers ?? t('apps.unlimited'),
            }),
        }),
        column.display({
          id: 'status',
          header: t('apps.columns.status'),
          cell: ({ row }) => (
            <StatusBadge
              status={row.original.status}
              tone={STATUS_TONE}
              label={t(`apps.status.${row.original.status}`)}
              title={row.original.statusReason ?? undefined}
            />
          ),
        }),
        column.display({
          id: 'modules',
          header: t('apps.columns.modules'),
          cell: ({ row }) => {
            const names = row.original.modules
              .toSorted((a, b) => a.sortOrder - b.sortOrder)
              .map((module) =>
                module.isActive ? module.name : t('apps.inactiveModule', { name: module.name }),
              );
            return names.length > 0 ? names.join(', ') : t('apps.noModules');
          },
        }),
        ...(canManage
          ? [
              column.display({
                id: 'actions',
                header: () => <span className="sr-only">{t('apps.columns.actions')}</span>,
                cell: ({ row }) => (
                  <SubscriptionActions company={company} subscription={row.original} />
                ),
              }),
            ]
          : []),
      ]),
    [t, canManage, company],
  );

  return (
    <div className="grid gap-4">
      <Can permission="cloudverify.subscription.manage">
        <div>
          <Button
            type="button"
            onClick={() => {
              setSubscribing(true);
            }}
          >
            <Add aria-hidden="true" />
            {t('apps.subscribe')}
          </Button>
        </div>
        <SubscriptionDialog
          companyId={company.id}
          company={company}
          open={subscribing}
          onOpenChange={setSubscribing}
        />
      </Can>
      <QueryState
        query={query}
        loading={<TableSkeleton columns={7} rows={3} />}
        empty={<EmptyState title={t('apps.empty')} />}
      >
        {(apps) => (
          <DataTable caption={t('apps.label')} columns={columns} data={apps} getRowId={getRowId} />
        )}
      </QueryState>
    </div>
  );
}
