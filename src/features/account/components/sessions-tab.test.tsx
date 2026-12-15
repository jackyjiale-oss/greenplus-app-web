import userEvent from '@testing-library/user-event';
import { http as mock } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { useSessionStore } from '@/stores/session-store';
import { render, screen, waitFor, within } from '@/test/render';

import { SessionsTab } from './sessions-tab';

const LOGIN = '/console/login';
const loginRoute = { path: LOGIN, element: <p>Login page</p> };

async function confirmDialog(user: ReturnType<typeof userEvent.setup>, name: RegExp | string) {
  const ask = await screen.findByRole('alertdialog');
  await user.click(within(ask).getByRole('button', { name }));
}

describe('sessions tab', () => {
  it('lists sessions with the current one marked', async () => {
    render(<SessionsTab signOutTo={LOGIN} />, { auth: 'staff' });

    expect(await screen.findByText('This session')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Active sessions' })).toBeInTheDocument();
    expect(screen.getByText('Safari on iPhone')).toBeInTheDocument();
    expect(screen.getByText('Firefox on macOS')).toBeInTheDocument();
    // Revoke is offered on the other sessions only.
    expect(screen.getAllByRole('button', { name: /^Revoke the session on/ })).toHaveLength(2);
  });

  it('shows the full user agent in a title', async () => {
    render(<SessionsTab signOutTo={LOGIN} />, { auth: 'staff' });
    await screen.findByText('Safari on iPhone');
    expect(document.querySelector('[title^="Mozilla/5.0 (iPhone"]')).not.toBeNull();
  });

  it('revoking another session refetches the list', async () => {
    const user = userEvent.setup();
    render(<SessionsTab signOutTo={LOGIN} />, { auth: 'staff' });

    await user.click(
      await screen.findByRole('button', { name: 'Revoke the session on Safari on iPhone' }),
    );
    await confirmDialog(user, 'Revoke');

    await waitFor(() => {
      expect(screen.queryByText('Safari on iPhone')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Firefox on macOS')).toBeInTheDocument();
    expect(screen.getByText('This session')).toBeInTheDocument();
  });

  it('cancelling the confirmation revokes nothing', async () => {
    const user = userEvent.setup();
    render(<SessionsTab signOutTo={LOGIN} />, { auth: 'staff' });

    await user.click(
      await screen.findByRole('button', { name: 'Revoke the session on Safari on iPhone' }),
    );
    await confirmDialog(user, 'Cancel');
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Safari on iPhone')).toBeInTheDocument();
  });

  it('sign out everywhere ends the local session and navigates to signOutTo', async () => {
    const user = userEvent.setup();
    const { router } = render(<SessionsTab signOutTo={LOGIN} />, {
      auth: 'staff',
      route: '/console/account',
      routes: [loginRoute],
    });

    await user.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    await confirmDialog(user, 'Sign out everywhere');

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(LOGIN);
    // The history entry is replaced: Back must not return to the account page.
    expect(router.state.historyAction).toBe('REPLACE');
    expect(mockDb.sessions.every((session) => session.status === 'revoked')).toBe(true);
    // The interceptor may have ended the session as `expired` first; the user asked to sign out.
    await waitFor(() => {
      expect(useSessionStore.getState().status).toBe('anonymous');
    });
    expect(useSessionStore.getState().endReason).toBe('signed-out');
  });

  it('a stale cursor answered with 400 offers the first page again', async () => {
    const user = userEvent.setup();
    server.use(
      mock.get(apiUrl('/auth/sessions'), ({ request }) => {
        if (new URL(request.url).searchParams.has('cursor')) {
          return problem(400, 'http.400', 'The cursor is not valid.');
        }
        return undefined;
      }),
    );
    const { router } = render(<SessionsTab signOutTo={LOGIN} />, {
      auth: 'staff',
      route: '/console/account?tab=sessions&cursor=stale',
    });

    await user.click(await screen.findByRole('button', { name: 'Back to the first page' }));
    expect(await screen.findByText('This session')).toBeInTheDocument();
    expect(router.state.location.search).not.toContain('cursor');
  });
});
