import { useParams } from 'react-router';

import { RequirePermission } from '@/core/auth';
import { AppPage } from '@/features/catalogue';

/** `/console/catalogue/apps/:appId`: one app. Needs `cloudverify.company.view`. */
export function Component() {
  const { appId = '' } = useParams();
  return (
    <RequirePermission permission="cloudverify.company.view">
      <AppPage key={appId} appId={appId} />
    </RequirePermission>
  );
}
