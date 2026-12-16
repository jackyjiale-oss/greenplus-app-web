import { useParams } from 'react-router';

import { RequirePermission } from '@/core/auth';
import { UserPage } from '@/features/users';

/** `/console/users/:userId`: one user. Needs `auth.user.view`. */
export function Component() {
  const { userId = '' } = useParams();
  return (
    <RequirePermission permission="auth.user.view">
      <UserPage key={userId} userId={userId} />
    </RequirePermission>
  );
}
