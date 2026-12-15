import { http, HttpResponse } from 'msw';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { render, screen } from '@/test/render';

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
