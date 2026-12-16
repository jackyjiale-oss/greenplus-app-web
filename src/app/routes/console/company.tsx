import { useParams } from 'react-router';

import { RequirePermission } from '@/core/auth';
import { CompanyPage } from '@/features/companies';

/** `/console/companies/:companyId`: one company. Needs `cloudverify.company.view`. */
export function Component() {
  const { companyId = '' } = useParams();
  return (
    <RequirePermission permission="cloudverify.company.view">
      <CompanyPage key={companyId} companyId={companyId} />
    </RequirePermission>
  );
}
