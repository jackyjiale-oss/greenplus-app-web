import { useTranslation } from 'react-i18next';

import { NotFoundState } from '@/components/feedback';
import { paths } from '@/config/paths';

/** The console's 404 page: its catch-all, inside the console shell. The view is the page, h1 included. */
export function Component() {
  const { t } = useTranslation();
  return (
    <NotFoundState
      headingLevel={1}
      backTo={{ to: paths.console.home(), label: t('actions.backToHome') }}
    />
  );
}
