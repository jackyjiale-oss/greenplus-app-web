import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/layout';

/** `/console/account`: a placeholder until the account page arrives (Task 15). */
export function Component() {
  const { t } = useTranslation();
  return <PageHeader title={t('pages.account')} />;
}
