import { RequirePermission } from '@/core/auth';
import { AuditTrailsPage } from '@/features/audit';

/** `/console/audit/trails`: The audit trail. Needs `audit.trails.view`. */
export function Component() {
  return (
    <RequirePermission permission="audit.trails.view">
      <AuditTrailsPage />
    </RequirePermission>
  );
}
