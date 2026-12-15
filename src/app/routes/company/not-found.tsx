import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { NotFoundState } from '@/components/feedback';
import { paths } from '@/config/paths';

/** A company's 404 page: the catch-all under `/c/:companyId`, inside the company shell. The view is the page. */
export function Component() {
  const { t } = useTranslation();
  const { companyId = '' } = useParams();
  return (
    <NotFoundState
      headingLevel={1}
      backTo={{ to: paths.company.home(companyId), label: t('actions.backToHome') }}
    />
  );
}
