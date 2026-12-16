import { useTranslation } from 'react-i18next';

import { StatusBadge } from '@/components/ui/status-badge';

import type { MemberStatus } from '../types';

const TONE = { Active: 'success', Disabled: 'neutral' } as const;

export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  const { t } = useTranslation('companyMembers');
  return <StatusBadge status={status} tone={TONE} label={t(`members.status.${status}`)} />;
}
