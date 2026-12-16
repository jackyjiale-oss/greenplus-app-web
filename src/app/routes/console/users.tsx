import { RequirePermission } from '@/core/auth';
import { UsersPage } from '@/features/users';

/** `/console/users`: every user. Needs `auth.user.view`. */
export function Component() {
  return (
    <RequirePermission permission="auth.user.view">
      <UsersPage />
    </RequirePermission>
  );
}
