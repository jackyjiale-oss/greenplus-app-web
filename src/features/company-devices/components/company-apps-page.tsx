import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { EmptyState, QueryState, TableSkeleton } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatDate } from '@/lib/format';

import { useCompanyApps } from '../hooks/use-company-apps';
import type { CompanyApp } from '../types';

const column = createDataTableColumnHelper<CompanyApp>();
const getRowId = (row: CompanyApp) => row.id;
const STATUS_TONE = { Active: 'success', Disabled: 'danger' } as const;

function activeModuleNames(app: CompanyApp): string[] {
  return app.modules
    .filter((module) => module.isActive)
    .toSorted((a, b) => a.sortOrder - b.sortOrder)
    .map((module) => module.name);
}

/** The company's subscribed apps, one row each (`/c/:companyId/apps`). The list is short, so it is not paged. */
export function CompanyAppsPage() {
  const { t } = useTranslation('companyDevices');
  const { companyId = '' } = useParams();
  const query = useCompanyApps(companyId);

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
          id: 'expires',
          header: t('apps.columns.expires'),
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
            const names = activeModuleNames(row.original);
            return names.length > 0 ? names.join(', ') : t('apps.noModules');
          },
        }),
      ]),
    [t],
  );

  return (
    <div className="grid gap-6">
      <PageHeader title={t('apps.title')} description={t('apps.description')} />
      <QueryState
        query={query}
        loading={<TableSkeleton columns={7} rows={3} />}
        empty={<EmptyState title={t('apps.empty')} />}
      >
        {(apps) => (
          <DataTable columns={columns} data={apps} getRowId={getRowId} caption={t('apps.label')} />
        )}
      </QueryState>
    </div>
  );
}
