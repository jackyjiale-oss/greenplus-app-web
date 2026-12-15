import { Outlet } from 'react-router';

import { AppShell } from '@/components/layout';
import { paths } from '@/config/paths';

import { consoleNavigation } from '../../navigation';
import { RequirePortal, RequirePortalAuth } from '../../portal-guards';
import { consolePortal } from '../../portals';

const USER_MENU = { signOutTo: paths.console.login(), accountPath: paths.console.account() };

/** The staff console's signed-in pages, inside its own shell. Page errors are caught below it (PageBoundary). */
export function Component() {
  return (
    <RequirePortalAuth portal={consolePortal}>
      <RequirePortal portal={consolePortal}>
        <AppShell navItems={consoleNavigation} homePath={paths.console.home()} userMenu={USER_MENU}>
          <Outlet />
        </AppShell>
      </RequirePortal>
    </RequirePortalAuth>
  );
}
