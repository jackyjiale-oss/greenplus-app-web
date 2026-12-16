import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, QueryState, TableSkeleton } from '@/components/feedback';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import {
  type CompanyDevice,
  companyDevicesQueryOptions,
  DEVICE_LIST_LIMIT,
  deviceDisplayName,
  DeviceActions,
  DeviceCapNote,
  DeviceReasonDialog,
  DeviceStatusBadge,
  useDeviceReasonDialog,
} from '@/features/company-devices';
import { formatRelative } from '@/lib/format';

export interface MemberDevicesTabProps {
  companyId: string;
  memberId: string;
  /** Offer the device actions. */
  canManage: boolean;
}

const column = createDataTableColumnHelper<CompanyDevice>();
const getRowId = (row: CompanyDevice) => row.id;

/** One member's devices. The API has no per-member list, so this filters the company's. */
export function MemberDevicesTab({ companyId, memberId, canManage }: MemberDevicesTabProps) {
  const { t } = useTranslation('companyMembers');
  const query = useQuery(companyDevicesQueryOptions(companyId));
  const reason = useDeviceReasonDialog(companyId);
  const { ask } = reason;

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'device',
          header: t('devices.columns.device'),
          cell: ({ row }) => {
            const { model, platform } = row.original;
            const detail = [model, platform].filter(Boolean).join(' · ');
            return (
              <div className="grid">
                <span className="font-medium">{deviceDisplayName(row.original)}</span>
                {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
              </div>
            );
          },
        }),
        column.display({
          id: 'requested',
          header: t('devices.columns.requested'),
          cell: ({ row }) => formatRelative(row.original.requestedAt),
        }),
        column.display({
          id: 'lastSeen',
          header: t('devices.columns.lastSeen'),
          cell: ({ row }) => formatRelative(row.original.lastSeenAt),
        }),
        column.display({
          id: 'status',
          header: t('devices.columns.status'),
          cell: ({ row }) => <DeviceStatusBadge status={row.original.status} />,
        }),
        ...(canManage
          ? [
              column.display({
                id: 'actions',
                header: t('devices.columns.actions'),
                cell: ({ row }) => (
                  <DeviceActions device={row.original} companyId={companyId} onAsk={ask} />
                ),
              }),
            ]
          : []),
      ]),
    [t, companyId, ask, canManage],
  );

  return (
    <>
      <QueryState query={query} loading={<TableSkeleton columns={canManage ? 5 : 4} rows={3} />}>
        {(all) => {
          const devices = all.filter((device) => device.memberId === memberId);
          // At the cap, an older device of this member may exist beyond the newest 200.
          const emptyTitle =
            all.length >= DEVICE_LIST_LIMIT
              ? t('devices.emptyAtCap', { count: DEVICE_LIST_LIMIT })
              : t('devices.empty');
          return (
            <div className="grid gap-3">
              {devices.length === 0 ? (
                <EmptyState title={emptyTitle} />
              ) : (
                <DataTable
                  columns={columns}
                  data={devices}
                  getRowId={getRowId}
                  caption={t('devices.label')}
                />
              )}
              <DeviceCapNote count={all.length} />
            </div>
          );
        }}
      </QueryState>
      {/* Outside the list: a refetch that drops the row must not close it. */}
      <DeviceReasonDialog {...reason.dialog} />
    </>
  );
}
