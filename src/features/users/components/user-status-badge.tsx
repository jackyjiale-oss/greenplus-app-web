import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';

import type { UserStatus } from '../types';

const TONE = { Active: 'success', Suspended: 'danger' } as const;

export interface UserStatusBadgeProps {
  status: UserStatus;
  isLockedOut: boolean;
}

/** A user's status as a coloured badge, with a neutral "Locked out" beside an Active one that is locked. */
export function UserStatusBadge({ status, isLockedOut }: UserStatusBadgeProps) {
  const { t } = useTranslation('users');
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusBadge status={status} tone={TONE} label={t(`list.status.${status}`)} />
      {isLockedOut && status === 'Active' ? (
        <Badge variant="secondary">{t('list.status.lockedOut')}</Badge>
      ) : null}
    </span>
  );
}
