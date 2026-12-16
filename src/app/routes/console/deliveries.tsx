import { RequirePermission } from '@/core/auth';
import { DeliveriesPage } from '@/features/deliveries';

/** `/console/deliveries`: The notification deliveries. Needs `notifications.delivery.view`. */
export function Component() {
  return (
    <RequirePermission permission="notifications.delivery.view">
      <DeliveriesPage />
    </RequirePermission>
  );
}
