import { Outlet } from 'react-router';

import { AuthLayout } from '@/components/layout';

/** The email-link pages: the centred auth layout, with no guard (signed-in and signed-out visitors alike). */
export function Component() {
  return (
    <AuthLayout>
      <Outlet />
    </AuthLayout>
  );
}
