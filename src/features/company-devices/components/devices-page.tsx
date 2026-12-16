import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { z } from 'zod';

import { EmptyState, QueryState, TableSkeleton } from '@/components/feedback';
import { type Crumb, PageHeader } from '@/components/layout';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useUrlState } from '@/hooks/use-url-state';
import { formatRelative } from '@/lib/format';

import { companyDevicesQueryOptions } from '../api/company-devices';
import { useDeviceReasonDialog } from '../hooks/use-device-reason-dialog';
import { DEVICE_STATUSES, deviceStatusSchema } from '../schemas/company-device';
import type { CompanyDevice } from '../types';
import { DeviceActions } from './device-actions';
import { DeviceCapNote } from './device-cap-note';
import { deviceDisplayName, memberLabel } from './device-labels';
import { DeviceReasonDialog } from './device-reason-dialog';
import { DeviceStatusBadge } from './device-status-badge';

const urlShape = { status: deviceStatusSchema.default('Pending') } satisfies Record<
  string,
  z.ZodType
>;

const column = createDataTableColumnHelper<CompanyDevice>();
const getRowId = (row: CompanyDevice) => row.id;

export interface DevicesPageProps {
  companyId: string;
  /** Where a device's member lives (the portal's and the console's differ). */
  memberLink: (memberId: string) => string;
  /** Offer the device actions; without it the page only lists. */
  canManage: boolean;
  breadcrumbs?: Crumb[];
}

/** A company's device approval queue, filtered by `?status=`. */
export function DevicesPage({ companyId, memberLink, canManage, breadcrumbs }: DevicesPageProps) {
  const { t } = useTranslation('companyDevices');
  const [{ status }, setUrlState] = useUrlState(urlShape);
  const query = useQuery(companyDevicesQueryOptions(companyId, status));
  const reason = useDeviceReasonDialog(companyId);
  const { ask } = reason;

  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'member',
          header: t('devices.columns.member'),
          cell: ({ row }) => {
            const { displayName, email } = row.original;
            return (
              <div className="grid">
                <Link
                  to={memberLink(row.original.memberId)}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {memberLabel(row.original, t('devices.unknownMember'))}
                </Link>
                {displayName && email && (
                  <span className="text-xs text-muted-foreground">{email}</span>
                )}
              </div>
            );
          },
        }),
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
    [t, companyId, ask, canManage, memberLink],
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('devices.title')}
        description={t('devices.description')}
        breadcrumbs={breadcrumbs}
      />
      <div className="grid max-w-xs gap-2">
        <Label htmlFor="device-status-filter">{t('devices.filter.label')}</Label>
        <Select
          value={status}
          onValueChange={(next) => {
            setUrlState({ status: deviceStatusSchema.parse(next) });
          }}
        >
          <SelectTrigger id="device-status-filter" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEVICE_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`devices.status.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <QueryState
        query={query}
        loading={<TableSkeleton columns={canManage ? 6 : 5} rows={4} />}
        empty={<EmptyState title={t(`devices.empty.${status}`)} />}
      >
        {(devices) => (
          <div className="grid gap-3">
            <DataTable
              columns={columns}
              data={devices}
              getRowId={getRowId}
              caption={t('devices.label')}
            />
            <DeviceCapNote count={devices.length} />
          </div>
        )}
      </QueryState>
      {/* Outside the list: a refetch that drops the row must not close it (see useDeviceReasonDialog). */}
      <DeviceReasonDialog {...reason.dialog} />
    </div>
  );
}
