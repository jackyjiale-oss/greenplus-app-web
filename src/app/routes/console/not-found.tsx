import { useTranslation } from 'react-i18next';

import { NotFoundState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { paths } from '@/config/paths';

/** The console's 404 page: its catch-all, inside the console shell (spec §7.1). */
export function Component() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('pages.notFound')} />
      <NotFoundState backTo={{ to: paths.console.home(), label: t('actions.backToHome') }} />
    </>
  );
}
