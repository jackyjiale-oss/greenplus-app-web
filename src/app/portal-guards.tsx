import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet, useNavigate, useParams, useSearchParams } from 'react-router';

import { EmptyState, ErrorState, ForbiddenState, PageLoader } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { Forbidden } from '@/components/ui/icons';
import { RequireAuth, safeReturnTo, useAuth } from '@/core/auth';

import { type Portal, type PortalAccess, portals, usePortalAccess } from './portals';

interface PortalGuardProps {
  portal: Portal;
  children?: ReactNode;
}

/** Sends signed-out users to the portal's own login page, and back afterwards. */
export function RequirePortalAuth({ portal, children }: PortalGuardProps) {
  return <RequireAuth loginPath={portal.loginPath}>{children}</RequireAuth>;
}

/** Lets in only users who may use `portal`; anyone else sees "No access" (spec §7.1). */
export function RequirePortal({ portal, children }: PortalGuardProps) {
  const { access, isPending, error, retry } = usePortalAccess();
  if (!access) return isPending ? <PageLoader variant="page" /> : null;
  // Access is only ever gained from more data (permissions, then companies), so a "yes" is final: the
  // console, which needs no companies, never waits for that query.
  if (portal.canUse(access)) return children ?? <Outlet />;
  if (isPending) return <PageLoader variant="page" />;
  // A failed memberships query is not "no companies": say so, with a retry.
  if (error) return <ErrorState error={error} onRetry={retry} headingLevel={1} />;
  return <NoPortalAccess portal={portal} access={access} />;
}

function NoPortalAccess({ portal, access }: { portal: Portal; access: PortalAccess }) {
  const { t } = useTranslation('auth');
  const { logout } = useAuth();
  const navigate = useNavigate();
  const other = portal.id === 'console' ? portals.company : portals.console;
  const canUseOther = other.canUse(access);

  return (
    <EmptyState
      icon={Forbidden}
      headingLevel={1}
      title={t('noAccess.title')}
      description={t(portal.id === 'console' ? 'noAccess.console' : 'noAccess.company')}
      action={
        <div className="flex flex-wrap items-center justify-center gap-2">
          {canUseOther ? (
            <Button asChild variant="outline">
              <Link to={other.homePath()}>
                {t(other.id === 'console' ? 'noAccess.goToConsole' : 'noAccess.goToCompany')}
              </Link>
            </Button>
          ) : null}
          <Button
            type="button"
            onClick={() => {
              void logout().then(() => navigate(portal.loginPath(), { replace: true }));
            }}
          >
            {t('noAccess.signOut')}
          </Button>
        </div>
      }
    />
  );
}

/**
 * For the portal's login-type pages: sends a user who may already use the portal to `returnTo` (inside
 * the portal) or its home. A signed-in user who may not stays, so they can sign in as someone else.
 */
export function RequirePortalGuest({ portal, children }: PortalGuardProps) {
  const { access } = usePortalAccess();
  const [searchParams] = useSearchParams();
  // A "yes" is final even while the companies are still loading (see RequirePortal).
  if (access && portal.canUse(access)) {
    return (
      <Navigate
        to={safeReturnTo(searchParams.get('returnTo'), {
          fallback: portal.homePath(),
          within: portal.isWithin,
        })}
        replace
      />
    );
  }
  return children ?? <Outlet />;
}

/** Inside `/c/:companyId`: the company must be one the user administers. */
export function RequireCompanyMembership({ children }: { children?: ReactNode }) {
  const { companyId } = useParams();
  const { access, isPending, error, retry } = usePortalAccess();
  if (access?.companies.some((c) => c.id === companyId)) return children ?? <Outlet />;
  if (isPending) return <PageLoader variant="page" />;
  if (error) return <ErrorState error={error} onRetry={retry} headingLevel={1} />;
  return <ForbiddenState headingLevel={1} />;
}
