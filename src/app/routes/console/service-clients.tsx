import { RequirePermission } from '@/core/auth';
import { ServiceClientsPage } from '@/features/service-clients';

/** `/console/service-clients`: the backends that may read connection strings. Needs `cloudverify.service_client.manage`. */
export function Component() {
  return (
    <RequirePermission permission="cloudverify.service_client.manage">
      <ServiceClientsPage />
    </RequirePermission>
  );
}
