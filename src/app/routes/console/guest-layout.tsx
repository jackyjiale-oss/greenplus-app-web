import { Outlet } from 'react-router';

import { AuthLayout } from '@/components/layout';
import { useClearLoginNoticeOnLeave } from '@/features/auth';

import { RequirePortalGuest } from '../../portal-guards';
import { consolePortal } from '../../portals';

/** The staff console's pages for signed-out users, in the centred auth layout. */
export function Component() {
  useClearLoginNoticeOnLeave();
  return (
    <RequirePortalGuest portal={consolePortal}>
      <AuthLayout>
        <Outlet />
      </AuthLayout>
    </RequirePortalGuest>
  );
}
