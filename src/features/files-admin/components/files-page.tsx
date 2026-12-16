import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { z } from 'zod';

import { ListErrorState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { AllSelect } from '@/components/ui/all-select';
import { CursorTable } from '@/components/ui/cursor-table';
import { createDataTableColumnHelper } from '@/components/ui/data-table';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { TextFilter } from '@/components/ui/text-filter';
import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';
import { useListFilters } from '@/hooks/use-list-filters';
import { formatBytes, formatDateTime, formatNumber } from '@/lib/format';

import { adminFilesQueryOptions } from '../api/files';
import { FILE_STATUSES } from '../constants';
import type { AdminFile } from '../types';

/** Filters in the URL. An unknown status parses to `undefined`, which is "All". */
const urlShape = {
  ownerUserId: z.string().optional(),
  status: z.enum(FILE_STATUSES).optional(),
} satisfies Record<string, z.ZodType>;

const STATUS_TONE = {
  Available: 'success',
  Scanning: 'warning',
  Quarantined: 'danger',
} as const satisfies Record<string, StatusTone>;

const isKnownStatus = (status: string): status is keyof typeof STATUS_TONE =>
  Object.keys(STATUS_TONE).includes(status);

const column = createDataTableColumnHelper<AdminFile>();
const getRowId = (row: AdminFile) => row.id;

/** Every user's uploaded files, read-only: filterable by owner and status. */
export function FilesPage() {
  const { t } = useTranslation('filesAdmin');
  const { hasPermission } = useAuth();
  const canViewUsers = hasPermission('auth.user.view');
  const { filters, setFilters, pagination } = useListFilters(urlShape, '-createdAt');
  const { ownerUserId, status } = filters;

  const query = useQuery(
    adminFilesQueryOptions({
      ...pagination.params,
      ...(ownerUserId ? { ownerUserId } : {}),
      ...(status ? { status } : {}),
    }),
  );

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'name',
          header: t('columns.name'),
          cell: ({ row }) => (
            <span className="block max-w-xs truncate font-medium" title={row.original.fileName}>
              {row.original.fileName}
            </span>
          ),
        }),
        column.display({
          id: 'kind',
          header: t('columns.kind'),
          cell: ({ row }) => {
            const known = z.enum(['Image', 'Document', 'Video']).safeParse(row.original.kind);
            return known.success ? t(`kind.${known.data}`) : row.original.kind;
          },
        }),
        column.display({
          id: 'type',
          header: t('columns.type'),
          cell: ({ row }) => row.original.contentType,
        }),
        column.display({
          id: 'size',
          header: t('columns.size'),
          cell: ({ row }) => formatBytes(row.original.sizeBytes),
        }),
        column.display({
          id: 'dimensions',
          header: t('columns.dimensions'),
          cell: ({ row }) => {
            const { width, height } = row.original;
            return width === null || height === null
              ? t('none')
              : `${formatNumber(width)} × ${formatNumber(height)}`;
          },
        }),
        column.display({
          id: 'status',
          header: t('columns.status'),
          cell: ({ row }) => (
            <StatusBadge
              status={row.original.status}
              tone={STATUS_TONE}
              label={
                isKnownStatus(row.original.status)
                  ? t(`status.${row.original.status}`)
                  : row.original.status
              }
            />
          ),
        }),
        column.display({
          id: 'owner',
          header: t('columns.owner'),
          cell: ({ row }) => {
            const id = row.original.ownerUserId;
            return canViewUsers ? (
              <Link to={paths.console.user(id)} className="underline-offset-4 hover:underline">
                {id}
              </Link>
            ) : (
              id
            );
          },
        }),
        column.display({
          id: 'uploaded',
          header: t('columns.uploaded'),
          cell: ({ row }) => formatDateTime(row.original.createdAt),
        }),
      ]),
    [t, canViewUsers],
  );

  return (
    <div className="grid gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <div className="flex flex-wrap gap-4">
        <TextFilter
          id="file-owner"
          label={t('filters.owner')}
          value={ownerUserId}
          onCommit={(next) => {
            setFilters({ ownerUserId: next });
          }}
        />
        <AllSelect
          id="file-status"
          label={t('filters.status')}
          value={status}
          options={FILE_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
          onChange={(next) => {
            setFilters({ status: next === null ? null : z.enum(FILE_STATUSES).parse(next) });
          }}
        />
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
          label={t('label')}
          columns={columns}
          page={query.data}
          pagination={pagination}
          isFetching={query.isFetching}
          getRowId={getRowId}
          empty={t('empty')}
        />
      )}
    </div>
  );
}
