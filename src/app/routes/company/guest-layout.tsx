import { Outlet } from 'react-router';

import { AuthLayout } from '@/components/layout';
import { useClearLoginNoticeOnLeave } from '@/features/auth';

import { RequirePortalGuest } from '../../portal-guards';
import { companyPortal } from '../../portals';

/** The company admin portal's pages for signed-out users, in the centred auth layout. */
export function Component() {
  useClearLoginNoticeOnLeave();
  return (
    <RequirePortalGuest portal={companyPortal}>
      <AuthLayout>
        <Outlet />
      </AuthLayout>
    </RequirePortalGuest>
  );
}
