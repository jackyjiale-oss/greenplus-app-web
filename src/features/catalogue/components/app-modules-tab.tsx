import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { Can, useAuth } from '@/core/auth';

import type { CatalogueApp, CatalogueModule } from '../types';
import { ActiveBadge } from './active-badge';
import { ModuleDialog } from './module-dialog';

const column = createDataTableColumnHelper<CatalogueModule>();
const getRowId = (row: CatalogueModule) => row.id;

/** The app's modules, with Add and per-row Edit for those who may manage the catalogue. */
export function AppModulesTab({ app }: { app: CatalogueApp }) {
  const { t } = useTranslation('catalogue');
  const { hasPermission } = useAuth();
  const canManage = hasPermission('cloudverify.catalog.manage');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string>();

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'code',
          header: t('modules.columns.code'),
          cell: ({ row }) => row.original.code,
        }),
        column.display({
          id: 'name',
          header: t('modules.columns.name'),
          cell: ({ row }) => row.original.name,
        }),
        column.display({
          id: 'sortOrder',
          header: t('modules.columns.sortOrder'),
          cell: ({ row }) => row.original.sortOrder,
        }),
        column.display({
          id: 'status',
          header: t('modules.columns.status'),
          cell: ({ row }) => <ActiveBadge isActive={row.original.isActive} />,
        }),
        ...(canManage
          ? [
              column.display({
                id: 'actions',
                header: () => <span className="sr-only">{t('modules.columns.actions')}</span>,
                cell: ({ row }) => (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('modules.editNamed', { name: row.original.name })}
                    onClick={() => {
                      setEditing(row.original.id);
                    }}
                  >
                    {t('modules.edit')}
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
      <Can permission="cloudverify.catalog.manage">
        <div>
          <Button
            type="button"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Add aria-hidden="true" />
            {t('modules.add')}
          </Button>
        </div>
        <ModuleDialog app={app} open={adding} onOpenChange={setAdding} />
        <ModuleDialog
          app={app}
          moduleId={editing}
          open={editing !== undefined}
          onOpenChange={(next) => {
            if (!next) setEditing(undefined);
          }}
        />
      </Can>
      <DataTable
        caption={t('modules.label')}
        columns={columns}
        data={app.modules}
        getRowId={getRowId}
        empty={t('modules.empty')}
      />
    </div>
  );
}
