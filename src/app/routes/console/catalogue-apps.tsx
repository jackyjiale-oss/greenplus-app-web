import { RequirePermission } from '@/core/auth';
import { AppsPage } from '@/features/catalogue';

/** `/console/catalogue/apps`: the app catalogue. Needs `cloudverify.company.view`. */
export function Component() {
  return (
    <RequirePermission permission="cloudverify.company.view">
      <AppsPage />
    </RequirePermission>
  );
}
