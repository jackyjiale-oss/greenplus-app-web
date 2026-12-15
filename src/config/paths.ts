/** A path builder that also carries its route pattern (for the router only). */
function route<const Pattern extends string, Args extends unknown[]>(
  pattern: Pattern,
  build: (...args: Args) => string,
) {
  return Object.assign(build, { pattern });
}

const withReturnTo = (path: string, returnTo?: string) =>
  returnTo ? `${path}?${new URLSearchParams({ returnTo }).toString()}` : path;

/**
 * Every route in one place (spec §7.1). Links use the builders, never raw strings:
 *   <Link to={paths.company.selectCompany()}>
 * `.pattern` (with :params) is for src/app/router.tsx.
 */
export const paths = {
  home: route('/', () => '/'),
  public: {
    forgotPassword: route('/forgot-password', () => '/forgot-password'),
    resetPassword: route('/reset-password', () => '/reset-password'),
    confirmEmail: route('/confirm-email', () => '/confirm-email'),
  },
  /** The company admin portal, at the site root. */
  company: {
    login: route('/login', (returnTo?: string) => withReturnTo('/login', returnTo)),
    selectCompany: route('/select-company', () => '/select-company'),
    home: route('/c/:companyId', (companyId: string) => `/c/${encodeURIComponent(companyId)}`),
    account: route(
      '/c/:companyId/account',
      (companyId: string) => `/c/${encodeURIComponent(companyId)}/account`,
    ),
  },
  /** The staff console, under /console. */
  console: {
    login: route('/console/login', (returnTo?: string) => withReturnTo('/console/login', returnTo)),
    home: route('/console', () => '/console'),
    account: route('/console/account', () => '/console/account'),
  },
  // Removed with the old app layout (Task 12).
  dashboard: route('/dashboard', () => '/dashboard'),
  forbidden: route('/403', () => '/403'),
  // plop:paths
};
