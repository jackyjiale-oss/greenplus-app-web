import { RequirePermission } from '@/core/auth';
import { SignInsPage } from '@/features/audit';

/** `/console/audit/sign-ins`: The sign-in log. Needs `auth.audit.view`. */
export function Component() {
  return (
    <RequirePermission permission="auth.audit.view">
      <SignInsPage />
    </RequirePermission>
  );
}
