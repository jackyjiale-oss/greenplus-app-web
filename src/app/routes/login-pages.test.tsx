import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import { paths } from '@/config/paths';
import { apiUrl } from '@/mocks/api-url';
import {
  DEMO_EMAILS,
  DEMO_MFA_CODE,
  DEMO_PASSWORD,
  DEMO_RECOVERY_CODE,
  type MockUserKey,
} from '@/mocks/fixtures/users';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { useSessionStore } from '@/stores/session-store';
import { act, render, screen, waitFor } from '@/test/render';

/** The real login routes, plus a probe page for each place a sign-in may end up. */
const loginRoutes: RouteObject[] = [
  {
    lazy: () => import('./company/guest-layout'),
    children: [{ path: paths.company.login.pattern, lazy: () => import('./company/login') }],
  },
  {
    lazy: () => import('./console/guest-layout'),
    children: [{ path: paths.console.login.pattern, lazy: () => import('./console/login') }],
  },
  { path: paths.console.home.pattern, element: <p>Console probe</p> },
  { path: paths.company.selectCompany.pattern, element: <p>Select company probe</p> },
  { path: paths.public.forgotPassword.pattern, element: <p>Forgot password probe</p> },
  { path: '/items', element: <p>Items probe</p> },
];

function renderAt(url: string) {
  // The UI itself sits at a path no test visits: every page under test comes from the routes.
  return render(<></>, { auth: 'anonymous', path: '/__ui', route: url, routes: loginRoutes });
}

async function fillCredentials(user: ReturnType<typeof userEvent.setup>, account: MockUserKey) {
  await user.type(await screen.findByLabelText('Email'), DEMO_EMAILS[account]);
  await user.type(screen.getByLabelText('Password'), DEMO_PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('console login page', () => {
  it('staff signs in to the console and lands on /console', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/console/login');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Staff sign-in' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Sign in to the GreenPlus console.')).toBeInTheDocument();
    await fillCredentials(user, 'staff');

    expect(await screen.findByText('Console probe')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/console');
  });

  it('companyadmin at /console/login is refused with the console copy and stays signed out', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/console/login');
    await fillCredentials(user, 'companyadmin');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "This account can't use the staff console.",
    );
    expect(router.state.location.pathname).toBe('/console/login');
    await waitFor(() => {
      expect(useSessionStore.getState().status).toBe('anonymous');
    });
    expect(screen.getByLabelText('Password')).toHaveValue('');
    // Signing out to refuse the account is a plain sign-out: it must not read as a replaced session.
    expect(useSessionStore.getState().endReason).toBe('signed-out');
    expect(
      screen.queryByText('You were signed out because this account signed in somewhere else.'),
    ).not.toBeInTheDocument();
  });

  it('superadmin goes through the MFA step with 123456', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/console/login');
    await fillCredentials(user, 'superadmin');

    expect(await screen.findByLabelText('Authenticator code')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Two-step verification' })).toBeVisible();
    await user.type(screen.getByLabelText('Authenticator code'), DEMO_MFA_CODE);
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByText('Console probe')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/console');
  });

  it('recovery code path works', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/console/login');
    await fillCredentials(user, 'superadmin');

    await user.click(await screen.findByRole('button', { name: 'Use a recovery code' }));
    expect(screen.queryByLabelText('Authenticator code')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Recovery code'), ` ${DEMO_RECOVERY_CODE} `);
    await user.click(screen.getByRole('checkbox', { name: 'Remember this device' }));
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByText('Console probe')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/console');
  });

  it('a wrong code shows the API error inline and stays on the MFA step', async () => {
    const user = userEvent.setup();
    renderAt('/console/login');
    await fillCredentials(user, 'superadmin');

    await user.type(await screen.findByLabelText('Authenticator code'), '000000');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The code is wrong.');
    expect(screen.getByLabelText('Authenticator code')).toBeInTheDocument();
    expect(screen.queryByText('Console probe')).not.toBeInTheDocument();
  });

  it('checks the code is 6 digits before calling the API, and Back returns to the password step', async () => {
    const user = userEvent.setup();
    renderAt('/console/login');
    await fillCredentials(user, 'superadmin');

    await user.type(await screen.findByLabelText('Authenticator code'), '12');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Enter the 6-digit code.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByLabelText('Authenticator code')).not.toBeInTheDocument();
  });

  it('an expired or invalid challenge is rejected inline, and Back works', async () => {
    server.use(
      http.post(apiUrl('/auth/login'), () =>
        HttpResponse.json({
          mfaRequired: true,
          challengeToken: 'expired-challenge',
          methods: ['totp', 'recovery_code'],
        }),
      ),
    );
    const user = userEvent.setup();
    renderAt('/console/login');
    await fillCredentials(user, 'superadmin');

    await user.type(await screen.findByLabelText('Authenticator code'), DEMO_MFA_CODE);
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The sign-in challenge is not valid.',
    );
    expect(screen.getByLabelText('Authenticator code')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });

  it('Back drops the challenge: the next password sign-in verifies with a fresh one', async () => {
    let logins = 0;
    const verified: string[] = [];
    server.use(
      http.post(apiUrl('/auth/login'), () => {
        logins += 1;
        return HttpResponse.json({
          mfaRequired: true,
          challengeToken: `challenge-${String(logins)}`,
          methods: ['totp', 'recovery_code'],
        });
      }),
      http.post(apiUrl('/auth/mfa/verify'), async ({ request }) => {
        const body = (await request.json()) as { challengeToken: string };
        verified.push(body.challengeToken);
        return problem(401, 'auth.invalid_mfa_code', 'The code is wrong.');
      }),
    );
    const user = userEvent.setup();
    renderAt('/console/login');
    await fillCredentials(user, 'superadmin');
    await user.type(await screen.findByLabelText('Authenticator code'), '000000');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: 'Back' }));
    // The form comes back empty: nothing of the first attempt is kept.
    expect(await screen.findByLabelText('Email')).toHaveValue('');
    await fillCredentials(user, 'superadmin');
    await user.type(await screen.findByLabelText('Authenticator code'), '000000');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByRole('alert');

    expect(verified).toEqual(['challenge-1', 'challenge-2']);
  });

  it('links to the company admin sign-in', async () => {
    renderAt('/console/login');
    expect(await screen.findByRole('link', { name: 'Company admin sign-in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });
});

describe('company login page', () => {
  it('companyadmin signs in and lands on /select-company', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/login');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText("Manage your company's users and devices.")).toBeInTheDocument();
    await fillCredentials(user, 'companyadmin');

    expect(await screen.findByText('Select company probe')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/select-company');
  });

  it('goes back to the page the user wanted, inside the portal', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/login?returnTo=%2Fitems');
    await fillCredentials(user, 'companyadmin');

    expect(await screen.findByText('Items probe')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/items');
  });

  it('user at /login is refused with the company copy', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/login');
    await fillCredentials(user, 'user');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "This account doesn't administer any company.",
    );
    expect(router.state.location.pathname).toBe('/login');
    await waitFor(() => {
      expect(useSessionStore.getState().status).toBe('anonymous');
    });
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });

  it('forgets the refusal once the user leaves the login page', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/login');
    await fillCredentials(user, 'user');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "This account doesn't administer any company.",
    );

    await act(() => router.navigate('/items'));
    expect(await screen.findByText('Items probe')).toBeInTheDocument();
    await act(() => router.navigate('/login'));

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never lets a user in when the memberships cannot be read, and signs them out', async () => {
    server.use(
      http.get(apiUrl('/cloud-verify/me/companies'), () =>
        problem(500, 'http.500', 'Server error'),
      ),
    );
    const user = userEvent.setup();
    const { router } = renderAt('/login');
    await fillCredentials(user, 'companyadmin');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    await waitFor(() => {
      expect(useSessionStore.getState().status).toBe('anonymous');
    });
  });

  it('links to the staff sign-in and to the password reset', async () => {
    renderAt('/login');
    expect(await screen.findByRole('link', { name: 'Staff sign-in' })).toHaveAttribute(
      'href',
      '/console/login',
    );
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('wrong password shows "Wrong email or password."', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(await screen.findByLabelText('Email'), DEMO_EMAILS.companyadmin);
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
  });

  it('validates before calling the API', async () => {
    const user = userEvent.setup();
    renderAt('/login');

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('This field is required')).toBeInTheDocument();
  });

  it('shows the replaced-session message, and drops it when a new sign-in starts', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().clear('replaced');
    renderAt('/login');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You were signed out because this account signed in somewhere else.',
    );

    await user.type(screen.getByLabelText('Email'), DEMO_EMAILS.companyadmin);
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Wrong email or password.')).toBeInTheDocument();
    expect(
      screen.queryByText('You were signed out because this account signed in somewhere else.'),
    ).not.toBeInTheDocument();
  });

  it('explains an expired session neutrally, and drops it when a new sign-in starts', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().clear('expired');
    renderAt('/console/login');

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('Your session has ended. Please sign in again.');
    // Neutral, not an error: nothing went wrong on the user's side.
    expect(notice).not.toHaveClass('text-destructive');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Email'), DEMO_EMAILS.staff);
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Wrong email or password.')).toBeInTheDocument();
    expect(
      screen.queryByText('Your session has ended. Please sign in again.'),
    ).not.toBeInTheDocument();
  });

  it.each([
    ['a sign-out', 'signed-out'],
    ['no previous session', undefined],
  ] as const)('says nothing about the session after %s', async (_name, reason) => {
    useSessionStore.getState().clear(reason);
    renderAt('/login');

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(
      screen.queryByText('Your session has ended. Please sign in again.'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('You were signed out because this account signed in somewhere else.'),
    ).not.toBeInTheDocument();
  });

  it('a 429 shows the retry seconds', async () => {
    server.use(
      http.post(apiUrl('/auth/login'), () =>
        HttpResponse.json(
          { status: 429, code: 'http.429', detail: 'Too many requests', traceId: 't' },
          { status: 429, headers: { 'retry-after': '30' } },
        ),
      ),
    );
    const user = userEvent.setup();
    renderAt('/login');
    await fillCredentials(user, 'companyadmin');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Try again in 30 seconds.',
    );
  });
});
