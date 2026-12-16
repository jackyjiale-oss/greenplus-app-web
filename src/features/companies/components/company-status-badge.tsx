import { useTranslation } from 'react-i18next';

import { StatusBadge } from '@/components/ui/status-badge';

import type { CompanyStatus } from '../types';

const TONE = { Active: 'success', Disabled: 'danger' } as const;

/** A company's status as a coloured badge. */
export function CompanyStatusBadge({ status }: { status: CompanyStatus }) {
  const { t } = useTranslation('companies');
  return <StatusBadge status={status} tone={TONE} label={t(`list.status.${status}`)} />;
}
