import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { StatusBadge } from '@/components/ui/status-badge';
import { Can, useAuth } from '@/core/auth';

import type { CompanyDatabase, CompanyDetail } from '../types';
import { DatabaseDialog } from './database-dialog';

const column = createDataTableColumnHelper<CompanyDatabase>();
const getRowId = (row: CompanyDatabase) => row.id;
const TONE = { Active: 'success', Inactive: 'neutral' } as const;

/** The company's databases, with Add and per-row Edit for those who may manage companies. */
export function CompanyDatabasesTab({ company }: { company: CompanyDetail }) {
  const { t } = useTranslation('companies');
  const { hasPermission } = useAuth();
  const canManage = hasPermission('cloudverify.company.manage');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CompanyDatabase>();

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'code',
          header: t('databases.columns.code'),
          cell: ({ row }) => row.original.code,
        }),
        column.display({
          id: 'databaseName',
          header: t('databases.columns.databaseName'),
          cell: ({ row }) => row.original.databaseName,
        }),
        column.display({
          id: 'label',
          header: t('databases.columns.label'),
          cell: ({ row }) => row.original.label,
        }),
        column.display({
          id: 'status',
          header: t('databases.columns.status'),
          cell: ({ row }) => {
            const status = row.original.isActive ? 'Active' : 'Inactive';
            return (
              <StatusBadge status={status} tone={TONE} label={t(`databases.status.${status}`)} />
            );
          },
        }),
        ...(canManage
          ? [
              column.display({
                id: 'actions',
                header: () => <span className="sr-only">{t('databases.columns.actions')}</span>,
                cell: ({ row }) => (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('databases.editNamed', { name: row.original.databaseName })}
                    onClick={() => {
                      setEditing(row.original);
                    }}
                  >
                    {t('databases.edit')}
                  </Button>
                ),
              }),
            ]
          : []),
      ]),
    [t, canManage],
  );

  return (
    <div className="grid gap-4">
      <Can permission="cloudverify.company.manage">
        <div>
          <Button
            type="button"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Add aria-hidden="true" />
            {t('databases.add')}
          </Button>
        </div>
        <DatabaseDialog companyId={company.id} open={adding} onOpenChange={setAdding} />
        <DatabaseDialog
          companyId={company.id}
          database={editing}
          open={editing !== undefined}
          onOpenChange={(next) => {
            if (!next) setEditing(undefined);
          }}
        />
      </Can>
      <DataTable
        caption={t('databases.label')}
        columns={columns}
        data={company.databases}
        getRowId={getRowId}
        empty={t('databases.empty')}
      />
    </div>
  );
}
