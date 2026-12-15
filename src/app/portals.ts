import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';
import { type AdministeredCompany, useAdministeredCompanies } from '@/features/auth';
import type { SessionUser } from '@/stores/session-store';

export type PortalId = 'console' | 'company';

export interface PortalAccess {
  user: SessionUser;
  /** The companies the user administers. Empty until the companies query has answered. */
  companies: readonly AdministeredCompany[];
}

/** One of the site's two portals: where its login and home are, which paths it owns, who may use it. */
export interface Portal {
  id: PortalId;
  loginPath: (returnTo?: string) => string;
  homePath: () => string;
  isWithin: (path: string) => boolean;
  canUse: (access: PortalAccess) => boolean;
}

/** The path as the router will match it: decoded and case-folded ("/Console/x", "/console%2Fx"). */
function normalise(path: string): string {
  try {
    return decodeURIComponent(path).toLowerCase();
  } catch {
    return path.toLowerCase();
  }
}

export const consolePortal: Portal = {
  id: 'console',
  loginPath: paths.console.login,
  homePath: paths.console.home,
  isWithin: (p) => {
    const path = normalise(p);
    return path === '/console' || path.startsWith('/console/');
  },
  canUse: ({ user }) => user.permissions.length > 0,
};

export const companyPortal: Portal = {
  id: 'company',
  loginPath: paths.company.login,
  homePath: paths.company.selectCompany,
  isWithin: (p) => !consolePortal.isWithin(p),
  canUse: ({ companies }) => companies.length > 0,
};

export const portals: Record<PortalId, Portal> = {
  console: consolePortal,
  company: companyPortal,
};

export interface PortalAccessState {
  /** Null when signed out. */
  access: PortalAccess | null;
  /** True while the session or the company memberships are still being read. */
  isPending: boolean;
  /** True while only the company memberships are pending: the console never has to wait for them. */
  isCompaniesPending: boolean;
  /** The companies query failed (offline, 5xx). That is not the same as "no companies". */
  error: unknown;
  retry: () => void;
}

/**
 * What the signed-in user may open (spec §7.1). The console depends on the session's permissions
 * alone, so `canUse` for it is right even while `isCompaniesPending`; the company portal needs the
 * memberships.
 */
export function usePortalAccess(): PortalAccessState {
  const { user, isLoading } = useAuth();
  const companies = useAdministeredCompanies();
  const isCompaniesPending = user !== null && companies.isPending;
  return {
    access: user ? { user, companies: companies.companies ?? [] } : null,
    isPending: isLoading || isCompaniesPending,
    isCompaniesPending,
    error: companies.error,
    retry: companies.refetch,
  };
}
