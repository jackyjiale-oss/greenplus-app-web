import { http, HttpResponse } from 'msw';
import type { ReactElement } from 'react';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { render, screen, type TestOptions, within } from '@/test/render';

import {
  RequireCompanyMembership,
  RequirePortal,
  RequirePortalAuth,
  RequirePortalGuest,
} from './portal-guards';
import { companyPortal, consolePortal } from './portals';

function LocationProbe({ label }: { label: string }) {
  const location = useLocation();
  return (
    <p>
      {label} {location.pathname}
      {location.search}
    </p>
  );
}

const consoleTree = (
  <RequirePortalAuth portal={consolePortal}>
    <RequirePortal portal={consolePortal}>
      <p>Console content</p>
    </RequirePortal>
  </RequirePortalAuth>
);
const companyTree = (
  <RequirePortalAuth portal={companyPortal}>
    <RequirePortal portal={companyPortal}>
      <p>Company content</p>
    </RequirePortal>
  </RequirePortalAuth>
);

describe('portal guards', () => {
  it('staff is let into the console', async () => {
    render(consoleTree, { auth: 'staff', route: '/console' });
    expect(await screen.findByText('Console content')).toBeInTheDocument();
  });

  it('the console does not wait for the companies query', async () => {
    server.use(http.get(apiUrl('/cloud-verify/me/companies'), () => new Promise(() => undefined)));
    render(consoleTree, { auth: 'staff', route: '/console' });
    expect(await screen.findByText('Console content')).toBeInTheDocument();
  });

  it('companyadmin at /console sees No access with a link to the company portal', async () => {
    render(consoleTree, { auth: 'companyadmin', route: '/console' });
    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.getByText("This account can't use the staff console.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the company admin portal' })).toHaveAttribute(
      'href',
      '/select-company',
    );
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByText('Console content')).not.toBeInTheDocument();
  });

  it('staff at the company portal sees No access with a link to the console', async () => {
    render(companyTree, { auth: 'staff', route: '/select-company' });
    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.getByText("This account doesn't administer any company.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the staff console' })).toHaveAttribute(
      'href',
      '/console',
    );
  });

  it('user sees No access in both portals and no cross link', async () => {
    const first = render(consoleTree, { auth: 'user', route: '/console' });
    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    first.unmount();

    render(companyTree, { auth: 'user', route: '/select-company' });
    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('Sign out ends the session and goes to the portal login page', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    render(consoleTree, {
      auth: 'user',
      route: '/console',
      routes: [{ path: '/console/login', element: <LocationProbe label="Console login" /> }],
    });
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Console login /console/login')).toBeInTheDocument();
  });

  it('signed-out visit to /c/company-a goes to /login?returnTo=%2Fc%2Fcompany-a', async () => {
    render(companyTree, {
      auth: 'anonymous',
      route: '/c/company-a',
      routes: [{ path: '/login', element: <LocationProbe label="Login" /> }],
    });
    expect(await screen.findByText('Login /login?returnTo=%2Fc%2Fcompany-a')).toBeInTheDocument();
  });

  it('signed-out visit to the console goes to the console login', async () => {
    render(consoleTree, {
      auth: 'anonymous',
      route: '/console/users',
      routes: [{ path: '/console/login', element: <LocationProbe label="Login" /> }],
    });
    expect(
      await screen.findByText('Login /console/login?returnTo=%2Fconsole%2Fusers'),
    ).toBeInTheDocument();
  });

  it('a failed companies query shows the error state with a retry, not No access', async () => {
    server.use(
      http.get(apiUrl('/cloud-verify/me/companies'), () =>
        HttpResponse.json({ title: 'Boom', status: 500 }, { status: 500 }),
      ),
    );
    render(companyTree, { auth: 'companyadmin', route: '/select-company' });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'No access' })).not.toBeInTheDocument();
  });

  it('a user denied the console still gets No access and Sign out when companies fail', async () => {
    server.use(
      http.get(apiUrl('/cloud-verify/me/companies'), () =>
        HttpResponse.json({ title: 'Boom', status: 500 }, { status: 500 }),
      ),
    );
    render(consoleTree, { auth: 'user', route: '/console' });
    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('the company error state offers Try again and Sign out', async () => {
    server.use(
      http.get(apiUrl('/cloud-verify/me/companies'), () =>
        HttpResponse.json({ title: 'Boom', status: 500 }, { status: 500 }),
      ),
    );
    render(companyTree, { auth: 'companyadmin', route: '/select-company' });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('a company admin never sees the guest form while memberships load', async () => {
    render(
      <RequirePortalGuest portal={companyPortal}>
        <p>Login form</p>
      </RequirePortalGuest>,
      {
        auth: 'companyadmin',
        route: '/login',
        routes: [{ path: '/select-company', element: <p>Company picker</p> }],
      },
    );
    expect(screen.queryByText('Login form')).not.toBeInTheDocument();
    expect(await screen.findByText('Company picker')).toBeInTheDocument();
    expect(screen.queryByText('Login form')).not.toBeInTheDocument();
  });

  describe('RequireCompanyMembership', () => {
    const membershipRoutes = [
      {
        path: '/c/:companyId',
        element: (
          <RequireCompanyMembership>
            <p>Company home</p>
          </RequireCompanyMembership>
        ),
      },
    ];

    it('lets a member in', async () => {
      render(<p>unused</p>, {
        auth: 'companyadmin',
        route: '/c/company-b',
        routes: membershipRoutes,
      });
      expect(await screen.findByText('Company home')).toBeInTheDocument();
    });

    it('a member of company-a only is refused company-b', async () => {
      server.use(
        http.get(apiUrl('/cloud-verify/me/companies'), () =>
          HttpResponse.json([
            {
              companyId: 'company-a',
              code: 'A',
              name: 'Acme Sdn Bhd',
              memberType: 'CompanyAdmin',
              isActive: true,
            },
          ]),
        ),
      );
      render(<p>unused</p>, {
        auth: 'companyadmin',
        route: '/c/company-b',
        routes: membershipRoutes,
      });
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: "You don't have access to this page",
        }),
      ).toBeInTheDocument();
    });

    it('companyadmin at /c/unknown sees the forbidden state', async () => {
      render(<p>unused</p>, {
        auth: 'companyadmin',
        route: '/c/unknown',
        routes: membershipRoutes,
      });
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: "You don't have access to this page",
        }),
      ).toBeInTheDocument();
      expect(screen.queryByText('Company home')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Choose a company' })).toHaveAttribute(
        'href',
        '/select-company',
      );
    });
  });

  describe('RequirePortalGuest', () => {
    const guestTree = (portal: typeof consolePortal) => (
      <RequirePortalGuest portal={portal}>
        <p>Login form</p>
      </RequirePortalGuest>
    );

    it('sends an eligible user home and leaves an ineligible one on the login page', async () => {
      const eligible = render(guestTree(consolePortal), {
        auth: 'staff',
        route: '/console/login',
        routes: [{ path: '/console', element: <p>Console home</p> }],
      });
      expect(await screen.findByText('Console home')).toBeInTheDocument();
      eligible.unmount();

      render(guestTree(consolePortal), { auth: 'user', route: '/console/login' });
      expect(await screen.findByText('Login form')).toBeInTheDocument();
    });

    it.each(['%2FConsole%2Fusers', '%2Fconsole%252Fusers', '%2FCONSOLE'])(
      'ignores a console returnTo that only differs in case or encoding: %s',
      async (returnTo) => {
        render(guestTree(companyPortal), {
          auth: 'companyadmin',
          route: `/login?returnTo=${returnTo}`,
          routes: [
            { path: '/*', element: <p>Wrong portal</p> },
            { path: '/select-company', element: <p>Company picker</p> },
          ],
        });
        expect(await screen.findByText('Company picker')).toBeInTheDocument();
      },
    );

    it('honours a returnTo inside the portal and ignores one from the other portal', async () => {
      const inside = render(guestTree(consolePortal), {
        auth: 'staff',
        route: '/console/login?returnTo=%2Fconsole%2Fusers',
        routes: [{ path: '/console/users', element: <p>Users page</p> }],
      });
      expect(await screen.findByText('Users page')).toBeInTheDocument();
      inside.unmount();

      render(guestTree(companyPortal), {
        auth: 'companyadmin',
        route: '/login?returnTo=%2Fconsole%2Fusers',
        routes: [
          { path: '/console/users', element: <p>Users page</p> },
          { path: '/select-company', element: <p>Company picker</p> },
        ],
      });
      expect(await screen.findByText('Company picker')).toBeInTheDocument();
    });
  });
});

const failCompanies = () => {
  server.use(
    http.get(apiUrl('/cloud-verify/me/companies'), () =>
      HttpResponse.json({ title: 'Boom', status: 500 }, { status: 500 }),
    ),
  );
};

const membershipTree = (
  <RequireCompanyMembership>
    <p>Company home</p>
  </RequireCompanyMembership>
);

describe('every denied view is a page of its own', () => {
  // A denial replaces the portal's shell (the user may not see its navigation), so it brings its own
  // layout: one <main id="main-content"> (the skip link and focus target) holding the page's only h1.
  it.each<[string, () => void, TestOptions & { ui: ReactElement }]>([
    [
      'companyadmin at the console',
      () => undefined,
      { ui: consoleTree, auth: 'companyadmin', route: '/console' },
    ],
    [
      'staff at the company portal',
      () => undefined,
      { ui: companyTree, auth: 'staff', route: '/select-company' },
    ],
    ['user at the console', () => undefined, { ui: consoleTree, auth: 'user', route: '/console' }],
    [
      'user at the console while companies fail',
      failCompanies,
      { ui: consoleTree, auth: 'user', route: '/console' },
    ],
    [
      'companyadmin at the company portal while companies fail',
      failCompanies,
      { ui: companyTree, auth: 'companyadmin', route: '/select-company' },
    ],
    [
      'companyadmin at a company they do not administer',
      () => undefined,
      { ui: membershipTree, auth: 'companyadmin', path: '/c/:companyId', route: '/c/unknown' },
    ],
    [
      'companyadmin at a company while companies fail',
      failCompanies,
      { ui: membershipTree, auth: 'companyadmin', path: '/c/:companyId', route: '/c/company-a' },
    ],
  ])(
    '%s: a main landmark with exactly one h1, and Sign out',
    async (_name, arrange, { ui, ...options }) => {
      arrange();
      render(ui, options);

      expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
      const main = screen.getByRole('main');
      expect(main).toHaveAttribute('id', 'main-content');
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(within(main).getByRole('heading', { level: 1 })).toBeInTheDocument();
      expect(
        screen.queryByText(/^(Console content|Company content|Company home)$/),
      ).not.toBeInTheDocument();
    },
  );

  it('the forbidden company view offers the company picker and Sign out', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    render(membershipTree, {
      auth: 'companyadmin',
      path: '/c/:companyId',
      route: '/c/unknown',
      routes: [{ path: '/login', element: <LocationProbe label="Login" /> }],
    });

    expect(await screen.findByRole('link', { name: 'Choose a company' })).toHaveAttribute(
      'href',
      '/select-company',
    );
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Login /login')).toBeInTheDocument();
  });
});
