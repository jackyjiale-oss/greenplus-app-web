import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { z } from 'zod';

import { ListErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { Add } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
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
import { useDebouncedUrlSearch } from '@/hooks/use-debounced-url-search';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDate, formatRelative } from '@/lib/format';

import { usersQueryOptions } from '../api/users';
import { USER_STATUSES, userStatusSchema } from '../schemas/user';
import type { UserListItem } from '../types';
import { CreateUserDialog } from './create-user-dialog';
import { UserStatusBadge } from './user-status-badge';

/** Filters in the URL. An unknown status parses to `undefined`, which is "All". */
const urlShape = {
  status: userStatusSchema.optional(),
  search: z.string().optional(),
} satisfies Record<string, z.ZodType>;

const DEFAULT_SORT = '-createdAt';
const SORTS = [DEFAULT_SORT, 'createdAt', 'email', '-email'] as const;
const ALL = 'all';

const column = createDataTableColumnHelper<UserListItem>();
const getRowId = (row: UserListItem) => row.id;

/** Every user: search by email prefix, status filter, sort and cursor paging, all in the URL. */
export function UsersPage() {
  const { t } = useTranslation('users');
  const [{ status, search }, setUrlState] = useUrlState(urlShape);
  const pagination = useCursorPagination({ defaultSort: DEFAULT_SORT });
  const [creating, setCreating] = useState(false);

  // The box keeps what is typed; the URL (and so the query) follows 300 ms after typing stops.
  const [typed, setTyped] = useDebouncedUrlSearch(search, (next) => {
    setUrlState({ search: next });
    pagination.reset();
  });

  const query = useQuery(
    usersQueryOptions({
      ...pagination.params,
      ...(status ? { status } : {}),
      ...(search ? { search } : {}),
    }),
  );
  const sort = pagination.params.sort ?? DEFAULT_SORT;

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'email',
          header: t('list.columns.email'),
          cell: ({ row }) => (
            <Link
              to={paths.console.user(row.original.id)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {row.original.email}
            </Link>
          ),
        }),
        column.display({
          id: 'name',
          header: t('list.columns.name'),
          cell: ({ row }) => row.original.displayName,
        }),
        column.display({
          id: 'status',
          header: t('list.columns.status'),
          cell: ({ row }) => (
            <UserStatusBadge status={row.original.status} isLockedOut={row.original.isLockedOut} />
          ),
        }),
        column.display({
          id: 'emailConfirmed',
          header: t('list.columns.emailConfirmed'),
          cell: ({ row }) => (row.original.emailConfirmed ? t('list.yes') : t('list.no')),
        }),
        column.display({
          id: 'lastSignIn',
          header: t('list.columns.lastSignIn'),
          cell: ({ row }) =>
            row.original.lastLoginAt ? formatRelative(row.original.lastLoginAt) : t('list.never'),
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
          <Can permission="auth.user.create">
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
      <div className="flex flex-wrap gap-4">
        <div className="grid min-w-56 gap-2">
          <Label htmlFor="user-search">{t('list.filters.search')}</Label>
          <Input
            id="user-search"
            type="search"
            autoComplete="off"
            placeholder={t('list.filters.searchPlaceholder')}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
            }}
          />
        </div>
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="user-status-filter">{t('list.filters.status')}</Label>
          <Select
            value={status ?? ALL}
            onValueChange={(next) => {
              setUrlState({ status: next === ALL ? null : userStatusSchema.parse(next) });
              pagination.reset();
            }}
          >
            <SelectTrigger id="user-status-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('list.status.all')}</SelectItem>
              {USER_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`list.status.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="user-sort">{t('list.filters.sort')}</Label>
          <Select
            value={sort}
            onValueChange={(next) => {
              pagination.setSort(next === DEFAULT_SORT ? undefined : next);
            }}
          >
            <SelectTrigger id="user-sort" className="w-full">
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
      <Can permission="auth.user.create">
        <CreateUserDialog open={creating} onOpenChange={setCreating} />
      </Can>
    </div>
  );
}
