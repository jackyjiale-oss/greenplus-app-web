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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDate } from '@/lib/format';

import { membersQueryOptions } from '../api/members';
import {
  MEMBER_STATUSES,
  MEMBER_TYPES,
  memberStatusSchema,
  memberTypeSchema,
} from '../schemas/company-member';
import type { CompanyMember, MemberAccess, MemberLinks } from '../types';
import { AddMemberDialog } from './add-member-dialog';
import { memberName } from './member-name';
import { MemberStatusBadge } from './member-status-badge';

/** Filters in the URL. An unknown value parses to `undefined`, which is "All". */
const urlShape = {
  memberType: memberTypeSchema.optional(),
  status: memberStatusSchema.optional(),
} satisfies Record<string, z.ZodType>;

const DEFAULT_SORT = 'createdAt';
const SORTS = [DEFAULT_SORT, '-createdAt'] as const;
const ALL = 'all';

const column = createDataTableColumnHelper<CompanyMember>();
const getRowId = (row: CompanyMember) => row.id;

export interface MembersPageProps {
  companyId: string;
  links: MemberLinks;
  access: MemberAccess;
}

/** A company's members: filters, sort and cursor paging, all in the URL. */
export function MembersPage({ companyId, links, access }: MembersPageProps) {
  const { t } = useTranslation('companyMembers');
  const [{ memberType, status }, setUrlState] = useUrlState(urlShape);
  const pagination = useCursorPagination({ defaultSort: DEFAULT_SORT });
  const [adding, setAdding] = useState(false);
  const query = useQuery(
    membersQueryOptions(companyId, {
      ...pagination.params,
      ...(memberType ? { memberType } : {}),
      ...(status ? { status } : {}),
    }),
  );
  const sort = pagination.params.sort ?? DEFAULT_SORT;

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'name',
          header: t('members.columns.name'),
          cell: ({ row }) => (
            <Link
              to={links.member(row.original.id)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {memberName(row.original, t('members.unknownMember'))}
            </Link>
          ),
        }),
        column.display({
          id: 'email',
          header: t('members.columns.email'),
          cell: ({ row }) => row.original.email,
        }),
        column.display({
          id: 'employeeCode',
          header: t('members.columns.employeeCode'),
          cell: ({ row }) => row.original.employeeCode,
        }),
        column.display({
          id: 'type',
          header: t('members.columns.type'),
          cell: ({ row }) => t(`members.type.${row.original.memberType}`),
        }),
        column.display({
          id: 'status',
          header: t('members.columns.status'),
          cell: ({ row }) => <MemberStatusBadge status={row.original.status} />,
        }),
        column.display({
          id: 'added',
          header: t('members.columns.added'),
          cell: ({ row }) => formatDate(row.original.createdAt),
        }),
      ]),
    [t, links],
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('members.title')}
        description={t('members.description')}
        breadcrumbs={links.parents ? [...links.parents, { label: t('members.title') }] : undefined}
        actions={
          access.canManage ? (
            <Button
              type="button"
              onClick={() => {
                setAdding(true);
              }}
            >
              <Add aria-hidden="true" />
              {t('members.add')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-wrap gap-4">
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="member-type-filter">{t('members.filters.type')}</Label>
          <Select
            value={memberType ?? ALL}
            onValueChange={(next) => {
              setUrlState({ memberType: next === ALL ? null : memberTypeSchema.parse(next) });
              pagination.reset();
            }}
          >
            <SelectTrigger id="member-type-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('members.type.all')}</SelectItem>
              {MEMBER_TYPES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`members.type.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="member-status-filter">{t('members.filters.status')}</Label>
          <Select
            value={status ?? ALL}
            onValueChange={(next) => {
              setUrlState({ status: next === ALL ? null : memberStatusSchema.parse(next) });
              pagination.reset();
            }}
          >
            <SelectTrigger id="member-status-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('members.status.all')}</SelectItem>
              {MEMBER_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`members.status.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-44 gap-2">
          <Label htmlFor="member-sort">{t('members.filters.sort')}</Label>
          <Select
            value={sort}
            onValueChange={(next) => {
              pagination.setSort(next === DEFAULT_SORT ? undefined : next);
            }}
          >
            <SelectTrigger id="member-sort" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`members.sort.${value}`)}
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
          label={t('members.label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
          empty={t('members.empty')}
        />
      )}
      {access.canManage && (
        <AddMemberDialog
          companyId={companyId}
          links={links}
          canManageAdmins={access.canManageAdmins}
          open={adding}
          onOpenChange={setAdding}
        />
      )}
    </div>
  );
}
