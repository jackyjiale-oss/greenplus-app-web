import { useTranslation } from 'react-i18next';

import { StatusBadge } from '@/components/ui/status-badge';

import type { DeviceStatus } from '../types';

const TONE = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Disabled: 'neutral',
} as const;

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const { t } = useTranslation('companyDevices');
  return <StatusBadge status={status} tone={TONE} label={t(`devices.status.${status}`)} />;
}
