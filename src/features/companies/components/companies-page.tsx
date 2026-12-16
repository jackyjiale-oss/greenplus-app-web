import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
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
import { useDebounce } from '@/hooks/use-debounce';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDate } from '@/lib/format';

import { companiesQueryOptions } from '../api/companies';
import { COMPANY_STATUSES, companyStatusSchema } from '../schemas/company';
import type { CompanyListItem } from '../types';
import { CompanyStatusBadge } from './company-status-badge';
import { CreateCompanyDialog } from './create-company-dialog';

/** Filters in the URL. An unknown status parses to `undefined`, which is "All". */
const urlShape = {
  status: companyStatusSchema.optional(),
  search: z.string().optional(),
} satisfies Record<string, z.ZodType>;

const DEFAULT_SORT = 'name';
const SORTS = [DEFAULT_SORT, '-name', '-createdAt', 'createdAt'] as const;
const ALL = 'all';

const column = createDataTableColumnHelper<CompanyListItem>();
const getRowId = (row: CompanyListItem) => row.id;

/** Every company: search, status filter, sort and cursor paging, all in the URL. */
export function CompaniesPage() {
  const { t } = useTranslation('companies');
  const [{ status, search }, setUrlState] = useUrlState(urlShape);
  const pagination = useCursorPagination({ defaultSort: DEFAULT_SORT });
  const [creating, setCreating] = useState(false);

  // The box keeps what is typed; the URL (and so the query) follows 300 ms after typing stops.
  const [typed, setTyped] = useState(search ?? '');
  const debounced = useDebounce(typed.trim());
  const applySearch = useEffectEvent((next: string) => {
    if (next === (search ?? '')) return;
    setUrlState({ search: next });
    pagination.reset();
  });
  useEffect(() => {
    applySearch(debounced);
  }, [debounced]);

  const query = useQuery(
    companiesQueryOptions({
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
          id: 'code',
          header: t('list.columns.code'),
          cell: ({ row }) => row.original.code,
        }),
        column.display({
          id: 'name',
          header: t('list.columns.name'),
          cell: ({ row }) => (
            <Link
              to={paths.console.company(row.original.id)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {row.original.name}
            </Link>
          ),
        }),
        column.display({
          id: 'status',
          header: t('list.columns.status'),
          cell: ({ row }) => <CompanyStatusBadge status={row.original.status} />,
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
          <Can permission="cloudverify.company.manage">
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
          <Label htmlFor="company-search">{t('list.filters.search')}</Label>
          <Input
            id="company-search"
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
          <Label htmlFor="company-status-filter">{t('list.filters.status')}</Label>
          <Select
            value={status ?? ALL}
            onValueChange={(next) => {
              setUrlState({ status: next === ALL ? null : companyStatusSchema.parse(next) });
              pagination.reset();
            }}
          >
            <SelectTrigger id="company-status-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('list.status.all')}</SelectItem>
              {COMPANY_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`list.status.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="company-sort">{t('list.filters.sort')}</Label>
          <Select
            value={sort}
            onValueChange={(next) => {
              pagination.setSort(next === DEFAULT_SORT ? undefined : next);
            }}
          >
            <SelectTrigger id="company-sort" className="w-full">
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
      <Can permission="cloudverify.company.manage">
        <CreateCompanyDialog open={creating} onOpenChange={setCreating} />
      </Can>
    </div>
  );
}
