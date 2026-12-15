import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet, useNavigate, useParams, useSearchParams } from 'react-router';

import { EmptyState, ErrorState, ForbiddenState, PageLoader } from '@/components/feedback';
import { AuthLayout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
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
  if (error) {
    // The console verdict does not depend on companies: only the cross link does, so leave it out.
    if (portal.id === 'console')
      return <NoPortalAccess portal={portal} access={access} noCrossLink />;
    // A failed memberships query is not "no companies": say so, with a retry and a way out.
    return <DeniedError portal={portal} error={error} onRetry={retry} />;
  }
  return <NoPortalAccess portal={portal} access={access} />;
}

/**
 * The page a guard shows instead of the portal (No access, a failed check, a company that is not the
 * user's). It takes the place of the portal's shell, whose navigation the user may not see, so it
 * brings its own layout: the centred auth layout, with the one `<main id="main-content">`.
 */
function DeniedPage({ children }: { children: ReactNode }) {
  return (
    <AuthLayout>
      <CardContent>{children}</CardContent>
    </AuthLayout>
  );
}

function DeniedError({
  portal,
  error,
  onRetry,
}: {
  portal: Portal;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <DeniedPage>
      <div className="grid gap-4">
        <ErrorState error={error} onRetry={onRetry} headingLevel={1} />
        <div className="flex justify-center">
          <SignOutButton portal={portal} />
        </div>
      </div>
    </DeniedPage>
  );
}

function SignOutButton({ portal }: { portal: Portal }) {
  const { t } = useTranslation('auth');
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <Button
      type="button"
      onClick={() => {
        void logout().then(() => navigate(portal.loginPath(), { replace: true }));
      }}
    >
      {t('noAccess.signOut')}
    </Button>
  );
}

function NoPortalAccess({
  portal,
  access,
  noCrossLink = false,
}: {
  portal: Portal;
  access: PortalAccess;
  noCrossLink?: boolean;
}) {
  const { t } = useTranslation('auth');
  const other = portal.id === 'console' ? portals.company : portals.console;
  const canUseOther = !noCrossLink && other.canUse(access);

  return (
    <DeniedPage>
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
            <SignOutButton portal={portal} />
          </div>
        }
      />
    </DeniedPage>
  );
}

/**
 * For the portal's login-type pages: sends a user who may already use the portal to `returnTo` (inside
 * the portal) or its home. A signed-in user who may not stays, so they can sign in as someone else.
 */
export function RequirePortalGuest({ portal, children }: PortalGuardProps) {
  const { access, isCompaniesPending } = usePortalAccess();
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
  // No flash of the login form for a company admin whose memberships are still loading.
  if (portal.id === 'company' && isCompaniesPending) return <PageLoader variant="page" />;
  return children ?? <Outlet />;
}

/** Inside `/c/:companyId`: the company must be one the user administers. */
export function RequireCompanyMembership({ children }: { children?: ReactNode }) {
  const { t } = useTranslation('auth');
  const { companyId } = useParams();
  const { access, isPending, error, retry } = usePortalAccess();
  if (access?.companies.some((c) => c.id === companyId)) return children ?? <Outlet />;
  if (isPending) return <PageLoader variant="page" />;
  if (error) return <DeniedError portal={portals.company} error={error} onRetry={retry} />;
  // Another company, or none at all: a way back to the user's own companies, and a way out.
  return (
    <DeniedPage>
      <div className="grid gap-4">
        <ForbiddenState
          headingLevel={1}
          backTo={{ to: portals.company.homePath(), label: t('picker.title') }}
        />
        <div className="flex justify-center">
          <SignOutButton portal={portals.company} />
        </div>
      </div>
    </DeniedPage>
  );
}
