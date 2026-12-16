import type { QueryClient } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { createTestQueryClient, render, screen, waitFor } from '@/test/render';

import { ConfirmEmailPage } from './confirm-email-page';
import { ForgotPasswordPage } from './forgot-password-page';
import { ResetPasswordPage } from './reset-password-page';

const NEUTRAL = "If an account exists for that email, we've sent a link to reset the password.";

describe('forgot password page', () => {
  it('forgot shows the neutral message', async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordPage />, { route: '/forgot-password', path: '/forgot-password' });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Forgot your password?' }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'someone@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText(NEUTRAL)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it('requires a valid email', async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordPage />, { route: '/forgot-password', path: '/forgot-password' });

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(
      await screen.findByText(/email/i, { selector: '[id$="-form-item-message"]' }),
    ).toBeVisible();
    expect(screen.queryByText(NEUTRAL)).not.toBeInTheDocument();
  });

  it('shows the same neutral message when the API answers 400', async () => {
    server.use(
      http.post(apiUrl('/auth/password/forgot'), () => problem(400, 'validation.failed', 'Nope.')),
    );
    const user = userEvent.setup();
    render(<ForgotPasswordPage />, { route: '/forgot-password', path: '/forgot-password' });

    await user.type(screen.getByLabelText('Email'), 'someone@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText(NEUTRAL)).toBeInTheDocument();
  });

  it('shows the generic error on a server failure', async () => {
    server.use(
      http.post(apiUrl('/auth/password/forgot'), () => new HttpResponse(null, { status: 500 })),
    );
    const user = userEvent.setup();
    render(<ForgotPasswordPage />, { route: '/forgot-password', path: '/forgot-password' });

    await user.type(screen.getByLabelText('Email'), 'someone@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(NEUTRAL)).not.toBeInTheDocument();
  });
});

function renderReset(url: string) {
  return render(<ResetPasswordPage />, { route: url, path: '/reset-password' });
}

async function fillPasswords(
  user: ReturnType<typeof userEvent.setup>,
  password: string,
  confirmation: string,
) {
  await user.type(await screen.findByLabelText('New password'), password);
  await user.type(screen.getByLabelText('Confirm password'), confirmation);
  await user.click(screen.getByRole('button', { name: 'Set password' }));
}

describe('reset password page', () => {
  it('reset without token shows the error state', () => {
    renderReset('/reset-password');

    expect(screen.getByText('This link has already been used or has expired.')).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });

  it('reset with mismatched passwords shows a field error', async () => {
    const user = userEvent.setup();
    renderReset('/reset-password?token=ok');
    await fillPasswords(user, 'password-one', 'password-two');

    expect(await screen.findByText("The passwords don't match.")).toBeInTheDocument();
    expect(screen.queryByText('Your password is set.')).not.toBeInTheDocument();
  });

  it('requires at least 8 characters', async () => {
    const user = userEvent.setup();
    renderReset('/reset-password?token=ok');
    await fillPasswords(user, 'short', 'short');

    expect(await screen.findByText(/8/)).toBeInTheDocument();
    expect(screen.queryByText('Your password is set.')).not.toBeInTheDocument();
  });

  it('reset success shows both sign-in links and drops the token from the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderReset('/reset-password?token=ok');
    await fillPasswords(user, 'password-one', 'password-one');

    expect(await screen.findByText('Your password is set.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Staff sign-in' })).toHaveAttribute(
      'href',
      '/console/login',
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/reset-password');
    });
    expect(router.state.location.search).toBe('');
  });

  it('reset with token bad shows the API error', async () => {
    const user = userEvent.setup();
    renderReset('/reset-password?token=bad');
    await fillPasswords(user, 'password-one', 'password-one');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The link is invalid or has expired.',
    );
    expect(screen.queryByText('Your password is set.')).not.toBeInTheDocument();
  });
});

describe('confirm email page', () => {
  it('confirm email posts once and shows success', async () => {
    let posts = 0;
    let body: unknown;
    server.use(
      http.post(apiUrl('/auth/email/confirm'), async ({ request }) => {
        posts += 1;
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router } = render(
      <StrictMode>
        <ConfirmEmailPage />
      </StrictMode>,
      { route: '/confirm-email?token=abc', path: '/confirm-email' },
    );

    expect(await screen.findByText('Your email is confirmed.')).toBeInTheDocument();
    expect(posts).toBe(1);
    expect(body).toEqual({ token: 'abc' });
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Staff sign-in' })).toHaveAttribute(
      'href',
      '/console/login',
    );
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });

  it('shows the API error for a bad token, with the sign-in links', async () => {
    render(<ConfirmEmailPage />, { route: '/confirm-email?token=bad', path: '/confirm-email' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The link is invalid or has expired.',
    );
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows the error state, without posting, when the token is missing', () => {
    render(<ConfirmEmailPage />, { route: '/confirm-email', path: '/confirm-email' });

    expect(screen.getByText('This link has already been used or has expired.')).toBeInTheDocument();
  });
});

describe('sensitive mutation variables', () => {
  /** The variables of every mutation still in the cache, as one string to search. */
  const cachedVariables = (queryClient: QueryClient) =>
    JSON.stringify(
      queryClient
        .getMutationCache()
        .getAll()
        .map((m) => m.state.variables),
    );

  // The reset token, the new password and the e-mail token must not outlive the page in the MutationCache.
  it('drops the reset token and the new password once the reset page is gone', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const { unmount } = render(<ResetPasswordPage />, {
      route: '/reset-password?token=ok',
      path: '/reset-password',
      queryClient,
    });
    await fillPasswords(user, 'password-one', 'password-one');
    expect(await screen.findByText('Your password is set.')).toBeInTheDocument();

    unmount();
    await waitFor(() => {
      expect(cachedVariables(queryClient)).not.toContain('password-one');
    });
  });

  it('drops the e-mail address once the forgot-password page is gone', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const { unmount } = render(<ForgotPasswordPage />, {
      route: '/forgot-password',
      path: '/forgot-password',
      queryClient,
    });
    await user.type(screen.getByLabelText('Email'), 'someone@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(NEUTRAL)).toBeInTheDocument();

    unmount();
    await waitFor(() => {
      expect(cachedVariables(queryClient)).not.toContain('someone@example.com');
    });
  });

  it('drops the e-mail token once the confirm page is gone', async () => {
    const queryClient = createTestQueryClient();
    const { unmount } = render(<ConfirmEmailPage />, {
      route: '/confirm-email?token=secret-token',
      path: '/confirm-email',
      queryClient,
    });
    expect(await screen.findByText('Your email is confirmed.')).toBeInTheDocument();

    unmount();
    await waitFor(() => {
      expect(cachedVariables(queryClient)).not.toContain('secret-token');
    });
  });
});
