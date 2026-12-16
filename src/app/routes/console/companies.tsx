import { RequirePermission } from '@/core/auth';
import { CompaniesPage } from '@/features/companies';

/** `/console/companies`: every company. Needs `cloudverify.company.view`. */
export function Component() {
  return (
    <RequirePermission permission="cloudverify.company.view">
      <CompaniesPage />
    </RequirePermission>
  );
}
