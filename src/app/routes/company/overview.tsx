import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { EmptyState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { useAdministeredCompanies } from '@/features/auth';

/** `/c/:companyId`: the company's overview. Its content arrives with the company tools (plan 2). */
export function Component() {
  const { t } = useTranslation();
  const { companyId } = useParams();
  const { companies } = useAdministeredCompanies();
  // RequireCompanyMembership has already checked that the user administers this company.
  const company = companies?.find((c) => c.id === companyId);

  return (
    <>
      <PageHeader title={company?.name ?? t('pages.overview')} />
      <EmptyState description={t('companyOverview.comingSoon')} />
    </>
  );
}
