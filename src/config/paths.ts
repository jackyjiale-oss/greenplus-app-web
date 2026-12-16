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
    members: route(
      '/c/:companyId/members',
      (companyId: string) => `/c/${encodeURIComponent(companyId)}/members`,
    ),
    member: route(
      '/c/:companyId/members/:memberId',
      (companyId: string, memberId: string) =>
        `/c/${encodeURIComponent(companyId)}/members/${encodeURIComponent(memberId)}`,
    ),
    devices: route(
      '/c/:companyId/devices',
      (companyId: string, status?: string) =>
        `/c/${encodeURIComponent(companyId)}/devices${
          status && status !== 'Pending' ? `?${new URLSearchParams({ status }).toString()}` : ''
        }`,
    ),
    apps: route(
      '/c/:companyId/apps',
      (companyId: string) => `/c/${encodeURIComponent(companyId)}/apps`,
    ),
  },
  /** The staff console, under /console. */
  console: {
    login: route('/console/login', (returnTo?: string) => withReturnTo('/console/login', returnTo)),
    home: route('/console', () => '/console'),
    account: route('/console/account', () => '/console/account'),
    companies: route('/console/companies', () => '/console/companies'),
    company: route(
      '/console/companies/:companyId',
      (companyId: string) => `/console/companies/${encodeURIComponent(companyId)}`,
    ),
    companyMembers: route(
      '/console/companies/:companyId/members',
      (companyId: string) => `/console/companies/${encodeURIComponent(companyId)}/members`,
    ),
    companyMember: route(
      '/console/companies/:companyId/members/:memberId',
      (companyId: string, memberId: string) =>
        `/console/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(memberId)}`,
    ),
    companyDevices: route(
      '/console/companies/:companyId/devices',
      (companyId: string, status?: string) =>
        `/console/companies/${encodeURIComponent(companyId)}/devices${
          status && status !== 'Pending' ? `?${new URLSearchParams({ status }).toString()}` : ''
        }`,
    ),
    catalogueApps: route('/console/catalogue/apps', () => '/console/catalogue/apps'),
    catalogueApp: route(
      '/console/catalogue/apps/:appId',
      (appId: string) => `/console/catalogue/apps/${encodeURIComponent(appId)}`,
    ),
    serviceClients: route('/console/service-clients', () => '/console/service-clients'),
    users: route('/console/users', () => '/console/users'),
    user: route(
      '/console/users/:userId',
      (userId: string) => `/console/users/${encodeURIComponent(userId)}`,
    ),
    roles: route('/console/roles', () => '/console/roles'),
    role: route(
      '/console/roles/:roleId',
      (roleId: string) => `/console/roles/${encodeURIComponent(roleId)}`,
    ),
    auditTrails: route('/console/audit/trails', () => '/console/audit/trails'),
    signIns: route('/console/audit/sign-ins', () => '/console/audit/sign-ins'),
    deliveries: route('/console/deliveries', () => '/console/deliveries'),
    files: route('/console/files', () => '/console/files'),
  },
  // plop:paths
};
