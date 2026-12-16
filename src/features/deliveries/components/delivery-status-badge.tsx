import { useTranslation } from 'react-i18next';

import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';

const TONE = {
  Pending: 'warning',
  Sent: 'success',
  DeadLettered: 'danger',
  Expired: 'neutral',
} as const satisfies Record<string, StatusTone>;

const isKnown = (status: string): status is keyof typeof TONE => Object.keys(TONE).includes(status);

/** A delivery's status as a badge. A status this build does not know shows as it came, in neutral. */
export function DeliveryStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation('deliveries');
  return (
    <StatusBadge
      status={status}
      tone={TONE}
      label={isKnown(status) ? t(`status.${status}`) : status}
    />
  );
}
