import { useParams } from 'react-router';

import { RequirePermission } from '@/core/auth';
import { RolePage } from '@/features/roles';

/** `/console/roles/:roleId`: one role. Needs `auth.role.view`. */
export function Component() {
  const { roleId = '' } = useParams();
  return (
    <RequirePermission permission="auth.role.view">
      <RolePage key={roleId} roleId={roleId} />
    </RequirePermission>
  );
}
