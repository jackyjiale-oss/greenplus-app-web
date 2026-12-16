import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { StatusBadge } from '@/components/ui/status-badge';
import { Can } from '@/core/auth';
import { formatRelative } from '@/lib/format';

import { serviceClientsQueryOptions, useCreateServiceClient } from '../api/service-clients';
import type { ServiceClient } from '../types';
import { CreateServiceClientDialog } from './create-service-client-dialog';
import { SecretDialog } from './secret-dialog';
import { ServiceClientActions } from './service-client-actions';

const column = createDataTableColumnHelper<ServiceClient>();
const getRowId = (row: ServiceClient) => row.id;
const TONE = { Active: 'success', Disabled: 'neutral' } as const;

/** Every service client: the backends that may read a company's connection string. Not paged. */
export function ServiceClientsPage() {
  const { t } = useTranslation('serviceClients');
  const query = useQuery(serviceClientsQueryOptions());
  const create = useCreateServiceClient();
  const [creating, setCreating] = useState(false);

  // However the page goes away, a secret that was not closed with Done must not stay in the cache.
  const { reset } = create;
  useEffect(() => reset, [reset]);

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'clientId',
          header: t('columns.clientId'),
          cell: ({ row }) => <span className="font-mono">{row.original.clientId}</span>,
        }),
        column.display({
          id: 'name',
          header: t('columns.name'),
          cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
        }),
        column.display({
          id: 'status',
          header: t('columns.status'),
          cell: ({ row }) => {
            const status = row.original.isActive ? 'Active' : 'Disabled';
            return <StatusBadge status={status} tone={TONE} label={t(`status.${status}`)} />;
          },
        }),
        column.display({
          id: 'secretRotatedAt',
          header: t('columns.secretChanged'),
          cell: ({ row }) => formatRelative(row.original.secretRotatedAt),
        }),
        column.display({
          id: 'actions',
          header: t('columns.actions'),
          cell: ({ row }) => (
            <Can permission="cloudverify.service_client.manage">
              <ServiceClientActions client={row.original} />
            </Can>
          ),
        }),
      ]),
    [t],
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Can permission="cloudverify.service_client.manage">
            <Button
              type="button"
              onClick={() => {
                setCreating(true);
              }}
            >
              <Add aria-hidden="true" />
              {t('create.submit')}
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
          caption={t('label')}
          columns={columns}
          data={query.data}
          isLoading={query.isPending}
          getRowId={getRowId}
          empty={t('empty')}
        />
      )}
      <Can permission="cloudverify.service_client.manage">
        <CreateServiceClientDialog create={create} open={creating} onOpenChange={setCreating} />
        {create.data ? (
          <SecretDialog
            secret={create.data.secret}
            clientId={create.data.clientId}
            onClose={create.reset}
          />
        ) : null}
      </Can>
    </div>
  );
}
