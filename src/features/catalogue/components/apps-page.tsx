import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { paths } from '@/config/paths';
import { Can } from '@/core/auth';

import { catalogueAppsQueryOptions } from '../api/apps';
import type { CatalogueApp } from '../types';
import { ActiveBadge } from './active-badge';
import { CreateAppDialog } from './create-app-dialog';

const column = createDataTableColumnHelper<CatalogueApp>();
const getRowId = (row: CatalogueApp) => row.id;

/** Every app of the catalogue, in display order. It is short, so it is not paged. */
export function AppsPage() {
  const { t } = useTranslation('catalogue');
  const query = useQuery(catalogueAppsQueryOptions());
  const [creating, setCreating] = useState(false);

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'name',
          header: t('list.columns.name'),
          cell: ({ row }) => (
            <Link
              to={paths.console.catalogueApp(row.original.id)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {row.original.name}
            </Link>
          ),
        }),
        column.display({
          id: 'code',
          header: t('list.columns.code'),
          cell: ({ row }) => row.original.code,
        }),
        column.display({
          id: 'status',
          header: t('list.columns.status'),
          cell: ({ row }) => <ActiveBadge isActive={row.original.isActive} />,
        }),
        column.display({
          id: 'modules',
          header: t('list.columns.modules'),
          cell: ({ row }) => row.original.modules.filter((module) => module.isActive).length,
        }),
        column.display({
          id: 'minAppVersion',
          header: t('list.columns.minAppVersion'),
          cell: ({ row }) => row.original.minAppVersion ?? t('list.noVersion'),
        }),
        column.display({
          id: 'latestAppVersion',
          header: t('list.columns.latestAppVersion'),
          cell: ({ row }) => row.original.latestAppVersion ?? t('list.noVersion'),
        }),
      ]),
    [t],
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('title')}
        description={t('list.description')}
        actions={
          <Can permission="cloudverify.catalog.manage">
            <Button
              type="button"
              onClick={() => {
                setCreating(true);
              }}
            >
              <Add aria-hidden="true" />
              {t('list.create')}
            </Button>
          </Can>
        }
      />
      {query.data === undefined && query.isError ? (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : (
        <DataTable
          caption={t('list.label')}
          columns={columns}
          data={query.data}
          isLoading={query.isPending}
          getRowId={getRowId}
          empty={t('list.empty')}
        />
      )}
      <Can permission="cloudverify.catalog.manage">
        <CreateAppDialog open={creating} onOpenChange={setCreating} />
      </Can>
    </div>
  );
}
