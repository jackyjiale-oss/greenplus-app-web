import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ListErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { paths } from '@/config/paths';
import { Can } from '@/core/auth';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { formatDate } from '@/lib/format';

import { rolesQueryOptions } from '../api/roles';
import type { RoleListItem } from '../types';
import { CreateRoleDialog } from './create-role-dialog';

const DEFAULT_SORT = 'name';
const SORTS = [DEFAULT_SORT, '-name', '-createdAt'] as const;

const column = createDataTableColumnHelper<RoleListItem>();
const getRowId = (row: RoleListItem) => row.id;

/** Every role: sort and cursor paging in the URL, and Create role for who may manage roles. */
export function RolesPage() {
  const { t } = useTranslation('roles');
  const pagination = useCursorPagination({ defaultSort: DEFAULT_SORT });
  const [creating, setCreating] = useState(false);
  const query = useQuery(rolesQueryOptions(pagination.params));
  const sort = pagination.params.sort ?? DEFAULT_SORT;

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'name',
          header: t('list.columns.name'),
          cell: ({ row }) => (
            <Link
              to={paths.console.role(row.original.id)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {row.original.name}
            </Link>
          ),
        }),
        column.display({
          id: 'description',
          header: t('list.columns.description'),
          cell: ({ row }) => row.original.description,
        }),
        column.display({
          id: 'type',
          header: t('list.columns.type'),
          cell: ({ row }) =>
            row.original.isSystem ? <Badge variant="secondary">{t('list.system')}</Badge> : null,
        }),
        column.display({
          id: 'permissions',
          header: t('list.columns.permissions'),
          cell: ({ row }) => row.original.permissionCount,
        }),
        column.display({
          id: 'created',
          header: t('list.columns.created'),
          cell: ({ row }) => formatDate(row.original.createdAt),
        }),
      ]),
    [t],
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('list.title')}
        description={t('list.description')}
        actions={
          <Can permission="auth.role.manage">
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
      <div className="grid max-w-xs min-w-44 gap-2">
        <Label htmlFor="role-sort">{t('list.filters.sort')}</Label>
        <Select
          value={sort}
          onValueChange={(next) => {
            pagination.setSort(next === DEFAULT_SORT ? undefined : next);
          }}
        >
          <SelectTrigger id="role-sort" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`list.sort.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
          label={t('list.label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
          empty={t('list.empty')}
        />
      )}
      <Can permission="auth.role.manage">
        <CreateRoleDialog open={creating} onOpenChange={setCreating} />
      </Can>
    </div>
  );
}
