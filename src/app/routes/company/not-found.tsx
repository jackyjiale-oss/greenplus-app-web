import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { NotFoundState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { paths } from '@/config/paths';

/** A company's 404 page: the catch-all under `/c/:companyId`, inside the company shell. */
export function Component() {
  const { t } = useTranslation();
  const { companyId = '' } = useParams();
  return (
    <>
      <PageHeader title={t('pages.notFound')} />
      <NotFoundState
        backTo={{ to: paths.company.home(companyId), label: t('actions.backToHome') }}
      />
    </>
  );
}
