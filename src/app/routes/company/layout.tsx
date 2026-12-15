import { useMemo } from 'react';
import { Outlet, useParams } from 'react-router';

import { AppShell } from '@/components/layout';
import { paths } from '@/config/paths';
import { CompanySwitcher } from '@/features/auth';

import { companyNavigation } from '../../navigation';
import { RequireCompanyMembership, RequirePortal, RequirePortalAuth } from '../../portal-guards';
import { companyPortal } from '../../portals';

/**
 * `/c/:companyId/*`: one company's pages, inside the company admin portal's shell. The route stays
 * matched when only the company changes, so the shell is not remounted by a switch.
 */
export function Component() {
  const { companyId = '' } = useParams();
  const navItems = useMemo(() => companyNavigation(companyId), [companyId]);
  const userMenu = useMemo(
    () => ({ signOutTo: paths.company.login(), accountPath: paths.company.account(companyId) }),
    [companyId],
  );

  return (
    <RequirePortalAuth portal={companyPortal}>
      <RequirePortal portal={companyPortal}>
        <RequireCompanyMembership>
          <AppShell
            navItems={navItems}
            homePath={paths.company.home(companyId)}
            headerExtras={<CompanySwitcher companyId={companyId} />}
            userMenu={userMenu}
          >
            <Outlet />
          </AppShell>
        </RequireCompanyMembership>
      </RequirePortal>
    </RequirePortalAuth>
  );
}
