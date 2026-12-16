import { RequirePermission } from '@/core/auth';
import { RolesPage } from '@/features/roles';

/** `/console/roles`: every role. Needs `auth.role.view`. */
export function Component() {
  return (
    <RequirePermission permission="auth.role.view">
      <RolesPage />
    </RequirePermission>
  );
}
