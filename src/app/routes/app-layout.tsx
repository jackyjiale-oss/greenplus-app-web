import { Outlet } from 'react-router';

import { AppShell } from '@/components/layout';
import { paths } from '@/config/paths';
import { RequireAuth } from '@/core/auth';

import { navigation } from '../navigation';

/** Signed-in pages, inside the app shell. Page errors are caught below it (see PageBoundary). */
export function Component() {
  return (
    <RequireAuth loginPath={paths.company.login}>
      <AppShell navItems={navigation}>
        <Outlet />
      </AppShell>
    </RequireAuth>
  );
}
