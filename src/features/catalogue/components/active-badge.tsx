import { useTranslation } from 'react-i18next';

import { StatusBadge } from '@/components/ui/status-badge';

const TONE = { Active: 'success', Inactive: 'neutral' } as const;

/** Active or Inactive, for an app or a module. */
export function ActiveBadge({ isActive }: { isActive: boolean }) {
  const { t } = useTranslation('catalogue');
  const status = isActive ? 'Active' : 'Inactive';
  return <StatusBadge status={status} tone={TONE} label={t(`status.${status}`)} />;
}
