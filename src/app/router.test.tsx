import { useSuspenseQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { createMemoryRouter, type RouteObject, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MyCompanyResponse } from '@/api/generated/model';
import { env } from '@/config/env';
import { paths } from '@/config/paths';
import { http } from '@/core/api';
import { apiUrl } from '@/mocks/api-url';
import { DEMO_EMAILS, DEMO_PASSWORD } from '@/mocks/fixtures/users';
import { server } from '@/mocks/server';
import { createTestQueryClient, seedMockSession } from '@/test/render';

import { AppProviders } from './providers';
import { routes } from './router';

function renderApp(url: string, tree: RouteObject[] = routes) {
  const router = createMemoryRouter(tree, { initialEntries: [url] });
  render(
    <AppProviders client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

async function signInAs(email: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), DEMO_PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

const ONE_COMPANY: MyCompanyResponse[] = [
  {
    companyId: 'company-a',
    code: 'ACME',
    name: 'Acme Sdn Bhd',
    memberType: 'CompanyAdmin',
    isActive: true,
  },
];

describe('app routes', () => {
  it('/ sends a signed-out visitor to /login', async () => {
    const router = renderApp('/');

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('sends visitors to login, then back to the page they asked for', async () => {
    const router = renderApp('/c/company-a');

    await signInAs(DEMO_EMAILS.companyadmin);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/c/company-a');
    await waitFor(() => {
      expect(document.title).toBe(`Overview · ${env.VITE_APP_NAME}`);
    });
  });

  it.each([
    ['a protocol-relative URL', '/login?returnTo=%2F%2Fevil.example'],
    ['a path with a tab that browsers drop', '/login?returnTo=%2F%09%2Fevil.example'],
  ])(
    'keeps the user on this site after signing in, even with %s as returnTo',
    async (_name, url) => {
      const router = renderApp(url);

      await signInAs(DEMO_EMAILS.companyadmin);

      // An unsafe returnTo is dropped for the portal's home.
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Choose a company' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/select-company');
    },
  );

  it('staff at /console sees the console shell and no company switcher', async () => {
    seedMockSession('staff');
    renderApp('/console');

    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('combobox', { name: 'Company' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toBe(`Console · ${env.VITE_APP_NAME}`);
    });
  });

  it('companyadmin at /select-company sees both companies', async () => {
    seedMockSession('companyadmin');
    renderApp('/select-company');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Choose a company' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acme Sdn Bhd' })).toHaveAttribute(
      'href',
      '/c/company-a',
    );
    expect(screen.getByRole('link', { name: 'Beta Trading' })).toHaveAttribute(
      'href',
      '/c/company-b',
    );
  });

  it('a single-company admin goes straight to its overview', async () => {
    server.use(
      mock.get(apiUrl('/cloud-verify/me/companies'), () => HttpResponse.json(ONE_COMPANY)),
    );
    seedMockSession('companyadmin');
    const router = renderApp('/select-company');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/c/company-a');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await screen.findByRole('link', { name: /Members.*26/ })).toBeInTheDocument();
    // With one company there is nothing to switch to.
    expect(screen.queryByRole('combobox', { name: 'Company' })).not.toBeInTheDocument();
  });

  it('the switcher moves /c/company-a/account to /c/company-b/account', async () => {
    const user = userEvent.setup();
    seedMockSession('companyadmin');
    const router = renderApp('/c/company-a/account');
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    const banner = screen.getByRole('banner');
    const switcher = screen.getByRole('combobox', { name: 'Company' });
    expect(switcher).toHaveTextContent('Acme Sdn Bhd');

    await user.click(switcher);
    await user.click(await screen.findByRole('option', { name: 'Beta Trading' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/c/company-b/account');
    });
    expect(screen.getByRole('combobox', { name: 'Company' })).toHaveTextContent('Beta Trading');
    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    // The shell stays mounted: switching companies does not rebuild the layout.
    expect(screen.getByRole('banner')).toBe(banner);
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '/c/company-b',
    );
  });

  it("switching company on a member page goes to the new company's home", async () => {
    const user = userEvent.setup();
    seedMockSession('companyadmin');
    const router = renderApp('/c/company-a/members/member-a-superadmin');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sara Superadmin' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Company' }));
    await user.click(await screen.findByRole('option', { name: 'Beta Trading' }));

    // member-a-superadmin does not exist in Beta Trading, so the switcher falls back to its home.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/c/company-b');
    });
  });

  it('the user menu links to the account page of the portal it is in', async () => {
    const user = userEvent.setup();
    seedMockSession('companyadmin');
    renderApp('/c/company-b');
    await user.click(
      await screen.findByRole('button', { name: 'Open user menu for Cara Companyadmin' }),
    );

    expect(screen.getByRole('menuitem', { name: 'Account' })).toHaveAttribute(
      'href',
      '/c/company-b/account',
    );
  });

  it('unknown /console/xyz renders not found inside the console shell', async () => {
    seedMockSession('staff');
    renderApp('/console/xyz');

    expect(
      await screen.findByRole('heading', { level: 1, name: "We couldn't find that page" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/console');
  });

  it('an unknown company page renders not found inside the company shell', async () => {
    seedMockSession('companyadmin');
    renderApp('/c/company-a/xyz');

    expect(
      await screen.findByRole('heading', { level: 1, name: "We couldn't find that page" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: 'Company' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute(
      'href',
      '/c/company-a',
    );
  });

  it.each([
    ['companyadmin at /console', 'companyadmin', '/console', 'No access'],
    ['staff at /select-company', 'staff', '/select-company', 'No access'],
    [
      'companyadmin at a company they do not administer',
      'companyadmin',
      '/c/unknown',
      "You don't have access to this page",
    ],
  ] as const)(
    '%s sees the denial as a page of its own, without the shell',
    async (_name, account, url, title) => {
      seedMockSession(account);
      renderApp(url);

      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
      // The navigation of a portal or company the user may not use stays hidden.
      expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    },
  );

  it('an unknown top-level path renders not found with a link to sign in', async () => {
    renderApp('/does-not-exist');

    expect(
      await screen.findByRole('heading', { level: 1, name: "We couldn't find that page" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
  });
});

describe('focus after navigation (WCAG 2.4.3)', () => {
  it('moves to the main content after a link click', async () => {
    const user = userEvent.setup();
    seedMockSession('staff');
    renderApp('/console/does-not-exist');

    await user.click(await screen.findByRole('link', { name: 'Back to home' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('moves to the main content after a programmatic navigation', async () => {
    seedMockSession('superadmin');
    const router = renderApp('/console');
    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();

    await act(() => router.navigate('/console/account'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('leaves focus alone on the first load', async () => {
    seedMockSession('superadmin');
    renderApp('/console');
    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });

  it('leaves focus alone on a redirect, so "Skip to main content" stays the first Tab stop', async () => {
    seedMockSession('companyadmin');
    const router = renderApp('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Choose a company' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/select-company');
    expect(document.body).toHaveFocus();
  });

  it('leaves focus alone when signing in redirects to the page the user wanted', async () => {
    renderApp('/c/company-a');

    await signInAs(DEMO_EMAILS.companyadmin);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveFocus();
  });
});

/**
 * The real route tree plus extra pages, added next to the console home: the group that `plop:routes`
 * inserts generated pages into. The test fails loudly if that group moves.
 */
function routesWithPages(pages: RouteObject[]): RouteObject[] {
  let insertions = 0;
  const walk = (list: RouteObject[]): RouteObject[] =>
    list.map((route) => {
      const children = route.children;
      if (!children) return route;
      if (children.some((child) => child.path === paths.console.home.pattern)) {
        insertions += 1;
        return { ...route, children: [...children, ...pages] };
      }
      return { ...route, children: walk(children) };
    });
  const tree = walk(routes);
  if (insertions !== 1)
    throw new Error('Expected exactly one route group to hold the console home route');
  return tree;
}

let healthy = false;

function QueryPage() {
  const { data } = useSuspenseQuery({
    queryKey: ['page-errors'],
    queryFn: async () => (await http.get<{ title: string }>('/page-errors')).data,
  });
  return <h1>{data.title}</h1>;
}

/** Throws while it renders, until `healthy` is set. */
function RecoveringPage() {
  if (!healthy) throw new Error('Not ready yet');
  return <h1>Recovered page</h1>;
}

const pages: RouteObject[] = [
  { path: '/console/page-errors/query', Component: QueryPage },
  { path: '/console/page-errors/render', Component: RecoveringPage },
  {
    path: '/console/page-errors/lazy',
    lazy: () => Promise.reject(new Error('Loading chunk failed')),
  },
  {
    path: '/console/page-errors/response',
    loader: () => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router loaders throw a Response
      throw new Response('Nothing here', { status: 404, statusText: 'Not Found' });
    },
  },
];

describe('errors on a page inside the console shell', () => {
  beforeEach(() => {
    healthy = false;
    seedMockSession('superadmin');
    // React and React Router print every error a boundary catches.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  const renderPage = (url: string) => renderApp(url, routesWithPages(pages));
  const expectShell = () => {
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
  };

  it('offers Try again for a failed suspense query, keeps the shell and recovers when the API answers', async () => {
    const user = userEvent.setup();
    server.use(
      mock.get(apiUrl('/page-errors'), () =>
        healthy
          ? HttpResponse.json({ title: 'Loaded page' })
          : HttpResponse.json({ code: 'SERVER' }, { status: 500 }),
      ),
    );
    renderPage('/console/page-errors/query');

    const retry = await screen.findByRole('button', { name: 'Try again' });
    expectShell();
    // The failed page replaces the whole page, h1 included: its message takes that place.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();

    healthy = true;
    await user.click(retry);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Loaded page' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expectShell();
  });

  it('shows the same fallback for a plain render error, and Try again renders the page again', async () => {
    const user = userEvent.setup();
    renderPage('/console/page-errors/render');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expectShell();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();

    healthy = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Recovered page' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clears the error when the user navigates to another page', async () => {
    const user = userEvent.setup();
    renderPage('/console/page-errors/render');
    await screen.findByRole('alert');

    const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
    await user.click(within(navigation).getByRole('link', { name: 'Home' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('still moves focus to the main content when the page the user navigated to fails', async () => {
    const router = renderPage('/console');
    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();

    await act(() => router.navigate('/console/page-errors/render'));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('leaves what only the router sees to RouteError: a chunk that fails to load', async () => {
    renderPage('/console/page-errors/lazy');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expectShell();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('leaves what only the router sees to RouteError: a thrown 404 response', async () => {
    renderPage('/console/page-errors/response');

    expect(
      await screen.findByRole('heading', { level: 1, name: "We couldn't find that page" }),
    ).toBeInTheDocument();
    expectShell();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/console');
  });
});

describe('signing out from the user menu', () => {
  it('sign out from the console returns to /console/login', async () => {
    const user = userEvent.setup();
    seedMockSession('superadmin');
    const router = renderApp('/console/account?x=1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open user menu for Sara Superadmin' }));
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    // RequirePortalAuth redirects to /console/login?returnTo=… once the session ends; the menu's own
    // navigation to the bare login page has to win, or the next user would sign in to the previous
    // user's last page.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/console/login');
      expect(router.state.location.search).toBe('');
    });
    expect(router.state.historyAction).toBe('REPLACE');
  });
});
