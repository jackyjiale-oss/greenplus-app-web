import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';

import { PageLoader } from '@/components/feedback';
import { paths } from '@/config/paths';

import type { RouteHandle } from './route-handle';
import { PageBoundary } from './routes/page-boundary';
import { RootLayout } from './routes/root-layout';
import { RouteError } from './routes/route-error';

const titled = (title: NonNullable<RouteHandle['title']>): RouteHandle => ({ title });

/** The page group of a shell: page errors are caught inside the shell (see PageBoundary). */
const pageGroup = (children: RouteObject[]): RouteObject => ({
  // A page's render and suspense errors are caught by PageBoundary (Try again, inside the shell).
  // `errorElement` handles what only the router sees: a page chunk that fails to load, a thrown
  // Response, a loader error.
  element: <PageBoundary />,
  errorElement: <RouteError />,
  children,
});

/**
 * The route tree (spec §7.1). Every page is lazy-loaded; the root shows <PageLoader /> while the first
 * chunk loads, and <RouteProgress /> during later navigations. The two portals never share a shell:
 * the staff console under /console, the company admin portal at the root, /select-company and
 * /c/:companyId. The page and feature generators (docs/generators.md) insert routes at
 * `plop:routes`, in the console.
 */
export const routes: RouteObject[] = [
  {
    id: 'root',
    element: <RootLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <PageLoader variant="page" />,
    children: [
      { index: true, element: <Navigate to={paths.company.selectCompany()} replace /> },
      {
        lazy: () => import('./routes/company/guest-layout'),
        children: [
          {
            path: paths.company.login.pattern,
            lazy: () => import('./routes/company/login'),
            handle: titled((i18n) => i18n.t('common:pages.login')),
          },
        ],
      },
      {
        lazy: () => import('./routes/console/guest-layout'),
        children: [
          {
            path: paths.console.login.pattern,
            lazy: () => import('./routes/console/login'),
            handle: titled((i18n) => i18n.t('common:pages.consoleLogin')),
          },
        ],
      },
      {
        lazy: () => import('./routes/public/layout'),
        children: [
          {
            path: paths.public.forgotPassword.pattern,
            lazy: () => import('./routes/public/forgot-password'),
            handle: titled((i18n) => i18n.t('common:pages.forgotPassword')),
          },
          {
            path: paths.public.resetPassword.pattern,
            lazy: () => import('./routes/public/reset-password'),
            handle: titled((i18n) => i18n.t('common:pages.resetPassword')),
          },
          {
            path: paths.public.confirmEmail.pattern,
            lazy: () => import('./routes/public/confirm-email'),
            handle: titled((i18n) => i18n.t('common:pages.confirmEmail')),
          },
          {
            // Outside both portals: the portals' own catch-alls are more specific and win.
            path: '*',
            lazy: () => import('./routes/public/not-found'),
            handle: titled((i18n) => i18n.t('common:pages.notFound')),
          },
        ],
      },
      {
        path: paths.company.selectCompany.pattern,
        lazy: () => import('./routes/company/select-company'),
        handle: titled((i18n) => i18n.t('common:pages.selectCompany')),
      },
      {
        // The staff console's shell. Pathless, so its pages carry their full /console/… paths.
        lazy: () => import('./routes/console/layout'),
        children: [
          pageGroup([
            {
              path: paths.console.home.pattern,
              lazy: () => import('./routes/console/home'),
              handle: titled((i18n) => i18n.t('common:pages.consoleHome')),
            },
            {
              path: paths.console.account.pattern,
              lazy: () => import('./routes/console/account'),
              handle: titled((i18n) => i18n.t('common:pages.account')),
            },
            {
              path: paths.console.companies.pattern,
              lazy: () => import('./routes/console/companies'),
              handle: titled((i18n) => i18n.t('common:pages.companies')),
            },
            {
              path: paths.console.company.pattern,
              lazy: () => import('./routes/console/company'),
              handle: titled((i18n) => i18n.t('common:pages.company')),
            },
            {
              path: paths.console.companyMembers.pattern,
              lazy: () => import('./routes/console/company-members'),
              handle: titled((i18n) => i18n.t('common:pages.members')),
            },
            {
              path: paths.console.companyMember.pattern,
              lazy: () => import('./routes/console/company-member'),
              handle: titled((i18n) => i18n.t('common:pages.member')),
            },
            {
              path: paths.console.companyDevices.pattern,
              lazy: () => import('./routes/console/company-devices'),
              handle: titled((i18n) => i18n.t('common:pages.devices')),
            },
            {
              path: paths.console.catalogueApps.pattern,
              lazy: () => import('./routes/console/catalogue-apps'),
              handle: titled((i18n) => i18n.t('common:pages.catalogueApps')),
            },
            {
              path: paths.console.catalogueApp.pattern,
              lazy: () => import('./routes/console/catalogue-app'),
              handle: titled((i18n) => i18n.t('common:pages.catalogueApp')),
            },
            {
              path: paths.console.serviceClients.pattern,
              lazy: () => import('./routes/console/service-clients'),
              handle: titled((i18n) => i18n.t('common:pages.serviceClients')),
            },
            {
              path: paths.console.users.pattern,
              lazy: () => import('./routes/console/users'),
              handle: titled((i18n) => i18n.t('common:pages.users')),
            },
            {
              path: paths.console.user.pattern,
              lazy: () => import('./routes/console/user'),
              handle: titled((i18n) => i18n.t('common:pages.user')),
            },
            {
              path: paths.console.roles.pattern,
              lazy: () => import('./routes/console/roles'),
              handle: titled((i18n) => i18n.t('common:pages.roles')),
            },
            {
              path: paths.console.role.pattern,
              lazy: () => import('./routes/console/role'),
              handle: titled((i18n) => i18n.t('common:pages.role')),
            },
            {
              path: paths.console.auditTrails.pattern,
              lazy: () => import('./routes/console/audit-trails'),
              handle: titled((i18n) => i18n.t('common:pages.auditTrails')),
            },
            {
              path: paths.console.signIns.pattern,
              lazy: () => import('./routes/console/sign-ins'),
              handle: titled((i18n) => i18n.t('common:pages.signIns')),
            },
            {
              path: paths.console.deliveries.pattern,
              lazy: () => import('./routes/console/deliveries'),
              handle: titled((i18n) => i18n.t('common:pages.deliveries')),
            },
            {
              path: paths.console.files.pattern,
              lazy: () => import('./routes/console/files'),
              handle: titled((i18n) => i18n.t('common:pages.files')),
            },
            // plop:routes
            {
              path: `${paths.console.home.pattern}/*`,
              lazy: () => import('./routes/console/not-found'),
              handle: titled((i18n) => i18n.t('common:pages.notFound')),
            },
          ]),
        ],
      },
      {
        // The company admin portal's shell, for one company. Changing :companyId keeps it mounted.
        path: paths.company.home.pattern,
        lazy: () => import('./routes/company/layout'),
        children: [
          pageGroup([
            {
              index: true,
              lazy: () => import('./routes/company/overview'),
              handle: titled((i18n) => i18n.t('common:pages.overview')),
            },
            {
              path: paths.company.members.pattern,
              lazy: () => import('./routes/company/members'),
              handle: titled((i18n) => i18n.t('common:pages.members')),
            },
            {
              path: paths.company.member.pattern,
              lazy: () => import('./routes/company/member'),
              handle: titled((i18n) => i18n.t('common:pages.member')),
            },
            {
              path: paths.company.devices.pattern,
              lazy: () => import('./routes/company/devices'),
              handle: titled((i18n) => i18n.t('common:pages.devices')),
            },
            {
              path: paths.company.apps.pattern,
              lazy: () => import('./routes/company/apps'),
              handle: titled((i18n) => i18n.t('common:pages.apps')),
            },
            {
              path: paths.company.account.pattern,
              lazy: () => import('./routes/company/account'),
              handle: titled((i18n) => i18n.t('common:pages.account')),
            },
            {
              path: '*',
              lazy: () => import('./routes/company/not-found'),
              handle: titled((i18n) => i18n.t('common:pages.notFound')),
            },
          ]),
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
