import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { http } from '@/core/api';
import { i18n } from '@/core/i18n';
import { logger } from '@/core/logger';
import { notify } from '@/core/notify';
import { sessionStore, STORAGE_KEYS } from '@/core/storage';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { DEMO_EMAILS, DEMO_MFA_CODE, DEMO_PASSWORD } from '@/mocks/fixtures/users';
import { server } from '@/mocks/server';
import { requireSession, requireStepUp, signInMock } from '@/mocks/session';
import { type SessionUser, useSessionStore } from '@/stores/session-store';
import { render, screen, seedMockSession } from '@/test/render';

import { AuthProvider } from './auth-provider';
import { stepUpController } from './step-up-controller';
import { getAccessToken, setAccessToken } from './token-store';
import { tokenStrategy } from './token-strategy';
import type { AuthStrategy, LoginOutcome } from './types';
import { useAuth } from './use-auth';

function Probe() {
  const { user, isAuthenticated, hasPermission, login, logout, verifyMfa, refreshUser, endReason } =
    useAuth();
  const [outcome, setOutcome] = useState<LoginOutcome | null>(null);
  return (
    <div>
      <p>{isAuthenticated ? `Signed in as ${user?.name ?? ''}` : 'Signed out'}</p>
      <p>{hasPermission('auth.role.manage') ? 'can create' : 'cannot create'}</p>
      <p>{`Ended: ${endReason ?? 'none'}`}</p>
      <p>{`Outcome: ${outcome?.kind ?? 'none'}`}</p>
      <button
        type="button"
        onClick={() => {
          void login({ email: DEMO_EMAILS.superadmin, password: DEMO_PASSWORD }).then(setOutcome);
        }}
      >
        Log in as superadmin
      </button>
      <button
        type="button"
        onClick={() => {
          if (outcome?.kind === 'mfa') {
            void verifyMfa({ challengeToken: outcome.challengeToken, code: '123456' });
          }
        }}
      >
        Verify code
      </button>
      <button
        type="button"
        onClick={() => {
          void refreshUser();
        }}
      >
        Refresh user
      </button>
      <button
        type="button"
        onClick={() => {
          void login({ email: DEMO_EMAILS.staff, password: DEMO_PASSWORD });
        }}
      >
        Log in as viewer
      </button>
      <button
        type="button"
        onClick={() => {
          void logout();
        }}
      >
        Log out
      </button>
    </div>
  );
}

describe('AuthProvider', () => {
  it('bootstraps a signed-in user from the stored refresh token', async () => {
    render(<Probe />, { auth: 'staff' });
    expect(await screen.findByText('Signed in as Sam Staff')).toBeInTheDocument();
    expect(screen.getByText('cannot create')).toBeInTheDocument();
    expect(screen.getByText('Ended: none')).toBeInTheDocument();
  });

  it('restores every permission of the signed-in user', async () => {
    render(<Probe />, { auth: 'superadmin' });
    expect(await screen.findByText('Signed in as Sara Superadmin')).toBeInTheDocument();
    expect(screen.getByText('can create')).toBeInTheDocument();
  });

  it('forgets the in-memory access token when it unmounts, and keeps the refresh token', async () => {
    const { unmount } = render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    expect(getAccessToken()).not.toBeNull();

    unmount();

    expect(getAccessToken()).toBeNull();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBe(mockDb.sessions[0]?.refreshToken);
  });

  it('starts signed out when no refresh token is stored', async () => {
    render(<Probe />, { auth: 'anonymous' });
    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: none')).toBeInTheDocument();
  });

  it('login with an MFA outcome leaves the session anonymous until verifyMfa', async () => {
    const user = userEvent.setup();
    render(<Probe />, { auth: 'anonymous' });

    await user.click(await screen.findByRole('button', { name: 'Log in as superadmin' }));
    expect(await screen.findByText('Outcome: mfa')).toBeInTheDocument();
    expect(screen.getByText('Signed out')).toBeInTheDocument();
    expect(useSessionStore.getState().status).toBe('anonymous');
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Verify code' }));
    expect(await screen.findByText('Signed in as Sara Superadmin')).toBeInTheDocument();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBe(mockDb.sessions[0]?.refreshToken);
  });

  it('refreshUser re-reads the user without clearing cached data', async () => {
    const user = userEvent.setup();
    const { queryClient } = render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    queryClient.setQueryData(['private'], 'kept');
    mockDb.profiles['user-staff'] = {
      displayName: 'Sam Renamed',
      locale: 'en',
      timeZone: 'Asia/Kuala_Lumpur',
      version: 2,
    };

    await user.click(screen.getByRole('button', { name: 'Refresh user' }));

    expect(await screen.findByText('Signed in as Sam Renamed')).toBeInTheDocument();
    expect(queryClient.getQueryData(['private'])).toBe('kept');
  });

  it('logs in and out, clearing cached data and session storage', async () => {
    const user = userEvent.setup();
    const { queryClient } = render(<Probe />, { auth: 'anonymous' });

    await user.click(await screen.findByRole('button', { name: 'Log in as viewer' }));
    expect(await screen.findByText('Signed in as Sam Staff')).toBeInTheDocument();
    expect(screen.getByText('cannot create')).toBeInTheDocument();

    queryClient.setQueryData(['private'], 'secret');
    sessionStore.set(STORAGE_KEYS.ui, 'draft');
    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: signed-out')).toBeInTheDocument();
    expect(queryClient.getQueryData(['private'])).toBeUndefined();
    expect(sessionStore.get(STORAGE_KEYS.ui)).toBeNull();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
  });

  it('ends the session when a refresh after a 401 fails', async () => {
    render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(
      mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })),
      mock.post(apiUrl('/auth/token/refresh'), () => new HttpResponse(null, { status: 401 })),
    );

    await expect(http.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: expired')).toBeInTheDocument();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
  });

  it('ends the session once when several concurrent requests are refused together', async () => {
    const { queryClient } = render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    const clear = vi.spyOn(queryClient, 'clear');
    const setUser = vi.spyOn(logger, 'setUser');
    server.use(
      mock.get(apiUrl('/one'), () => new HttpResponse(null, { status: 401 })),
      mock.get(apiUrl('/two'), () => new HttpResponse(null, { status: 401 })),
      mock.get(apiUrl('/three'), () => new HttpResponse(null, { status: 401 })),
      mock.post(apiUrl('/auth/token/refresh'), () => new HttpResponse(null, { status: 401 })),
    );

    await Promise.allSettled([http.get('/one'), http.get('/two'), http.get('/three')]);

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(setUser).toHaveBeenCalledTimes(1);
    expect(setUser).toHaveBeenCalledWith(null);
  });

  it('keeps the session when the refresh fails for a reason that says nothing about it', async () => {
    render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(
      mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })),
      mock.post(apiUrl('/auth/token/refresh'), () => new HttpResponse(null, { status: 503 })),
    );

    await expect(http.get('/secure')).rejects.toMatchObject({ status: 503 });

    expect(screen.getByText('Signed in as Sara Superadmin')).toBeInTheDocument();
  });

  it('still signs out locally when the logout request fails, and says the server was not reached', async () => {
    const user = userEvent.setup();
    const warn = vi.spyOn(logger, 'warn');
    const notice = vi.spyOn(notify, 'warning');
    server.use(
      mock.post(apiUrl('/auth/logout'), () =>
        HttpResponse.json({ code: 'SERVER' }, { status: 500 }),
      ),
    );
    render(<Probe />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    // The entry carries the normalised error, never the raw Axios error (it holds the request).
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Sign-out request failed; the local session was cleared anyway',
      { error: expect.objectContaining({ name: 'AppError', status: 500 }) as unknown },
    );
    // The tokens are gone from this tab, but the server may still count the session as active: the user is
    // told when it ends, and the notice stays until they close it (a toast could go before it is read).
    expect(notice).toHaveBeenCalledExactlyOnceWith(
      "You're signed out on this device. We couldn't reach the server, so the session there ends when it expires or the next time you sign in.",
      expect.objectContaining({
        duration: Infinity,
        action: expect.objectContaining({ label: 'Close' }) as unknown,
      }),
    );
  });

  it('tells the user in their language', async () => {
    const user = userEvent.setup();
    const notice = vi.spyOn(notify, 'warning');
    await i18n.changeLanguage('ms');
    server.use(
      mock.post(apiUrl('/auth/logout'), () =>
        HttpResponse.json({ code: 'SERVER' }, { status: 500 }),
      ),
    );
    render(<Probe />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(notice).toHaveBeenCalledExactlyOnceWith(
      'Anda telah log keluar pada peranti ini. Kami tidak dapat menghubungi pelayan, jadi sesi di sana tamat apabila ia luput atau apabila anda log masuk semula.',
      expect.objectContaining({
        duration: Infinity,
        action: expect.objectContaining({ label: 'Tutup' }) as unknown,
      }),
    );
  });

  it('signs out after the access token expired, ending the server session too', async () => {
    const user = userEvent.setup();
    const notice = vi.spyOn(notify, 'warning');
    render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    setAccessToken('access.expired');

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: signed-out')).toBeInTheDocument();
    expect(mockDb.sessions[0]?.status).toBe('revoked');
    expect(notice).not.toHaveBeenCalled();
  });

  it('says signed-out, with no warning, when the session was already dead at sign-out', async () => {
    const user = userEvent.setup();
    const notice = vi.spyOn(notify, 'warning');
    render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    setAccessToken('access.expired');
    server.use(
      mock.post(apiUrl('/auth/token/refresh'), () => new HttpResponse(null, { status: 401 })),
    );

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: signed-out')).toBeInTheDocument();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
    expect(notice).not.toHaveBeenCalled();
  });

  it('shows no notice when the logout request succeeds', async () => {
    const user = userEvent.setup();
    const notice = vi.spyOn(notify, 'warning');
    render(<Probe />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(notice).not.toHaveBeenCalled();
  });

  it('ends the session when /auth/me fails, and logs why with a normalised error', async () => {
    const error = vi.spyOn(logger, 'error');
    server.use(
      mock.get(apiUrl('/auth/me'), () => HttpResponse.json({ code: 'SERVER' }, { status: 500 })),
    );
    render(<Probe />, { auth: 'superadmin' });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument(); // the bootstrap loader is gone
    expect(useSessionStore.getState().status).toBe('anonymous');
    expect(error).toHaveBeenCalledWith('Could not restore the session', {
      error: expect.objectContaining({ name: 'AppError', status: 500 }) as unknown,
    });
    // A server fault says nothing about the session: the refresh token stays for the next load.
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBe(mockDb.sessions[0]?.refreshToken);
  });

  it('logs a failure that did not come from http (a bad /auth/me body) as an AppError, not the raw error', async () => {
    const error = vi.spyOn(logger, 'error');
    server.use(mock.get(apiUrl('/auth/me'), () => HttpResponse.json({ unexpected: true })));
    render(<Probe />, { auth: 'superadmin' });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(error).toHaveBeenCalledExactlyOnceWith('Could not restore the session', {
      error: expect.objectContaining({ name: 'AppError' }) as unknown,
    });
  });
});

describe('AuthProvider with a class-based strategy', () => {
  const classUser: SessionUser = {
    id: 'class-user',
    name: 'Class User',
    email: 'class@example.com',
    roles: [],
    locale: 'en',
    permissions: [],
  };

  /** Its methods read `this`, so they only work when they are called on the strategy. */
  class ClassStrategy implements AuthStrategy {
    readonly calls: string[] = [];

    login(): Promise<LoginOutcome> {
      return Promise.resolve({ kind: 'signed-in', user: classUser });
    }

    verifyMfa(): Promise<SessionUser> {
      return Promise.resolve(classUser);
    }

    stepUp(): Promise<void> {
      return Promise.resolve();
    }

    logout(): Promise<void> {
      return Promise.resolve();
    }

    fetchCurrentUser(): Promise<SessionUser> {
      return Promise.resolve(classUser);
    }

    refresh(): Promise<void> {
      this.calls.push('refresh');
      return Promise.resolve();
    }

    prepareRequest(config: Parameters<AuthStrategy['prepareRequest']>[0]) {
      this.calls.push('prepareRequest');
      return config;
    }
  }

  it('calls prepareRequest and refresh on the strategy, so they keep their `this`', async () => {
    const strategy = new ClassStrategy();
    let answered = false;
    server.use(
      mock.get(apiUrl('/secure'), () => {
        if (answered) return HttpResponse.json({ ok: true });
        answered = true;
        return new HttpResponse(null, { status: 401 });
      }),
    );
    render(
      <AuthProvider strategy={strategy}>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByText('Signed in as Class User')).toBeInTheDocument();

    await expect(http.get('/secure')).resolves.toMatchObject({ data: { ok: true } });

    // The retry is prepared again, like any other request.
    expect(strategy.calls).toEqual(['prepareRequest', 'refresh', 'prepareRequest']);
  });
});

describe('AuthProvider: why the session ended', () => {
  it('ends a replaced session as replaced, without refreshing it', async () => {
    render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    const refresh = vi.spyOn(tokenStrategy, 'refresh');
    signInMock('staff'); // the same account signs in to the portal elsewhere

    await expect(http.get('/auth/me')).rejects.toMatchObject({ code: 'auth.session_replaced' });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: replaced')).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
  });

  it('ends a revoked session as expired', async () => {
    render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    const session = mockDb.sessions[0];
    if (session) session.status = 'revoked';

    await expect(http.get('/auth/me')).rejects.toMatchObject({
      code: 'auth.session_not_active',
    });

    expect(await screen.findByText('Ended: expired')).toBeInTheDocument();
  });

  it('keeps the replaced reason when refreshUser finds the session replaced', async () => {
    const user = userEvent.setup();
    render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    signInMock('staff');

    await user.click(screen.getByRole('button', { name: 'Refresh user' }));

    expect(await screen.findByText('Ended: replaced')).toBeInTheDocument();
  });

  it('says replaced, not signed-out, when the user signs out of a session already replaced', async () => {
    const user = userEvent.setup();
    const notice = vi.spyOn(notify, 'warning');
    render(<Probe />, { auth: 'staff' });
    await screen.findByText('Signed in as Sam Staff');
    signInMock('staff'); // signed in elsewhere while this tab sat idle

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: replaced')).toBeInTheDocument();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
    expect(notice).not.toHaveBeenCalled();
  });

  it('says replaced after a reload whose stored session was replaced meanwhile', async () => {
    seedMockSession('staff');
    signInMock('staff'); // replaces the stored session before this tab restores it

    render(<Probe />, { auth: 'anonymous' });

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Ended: replaced')).toBeInTheDocument();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
  });
});

describe('AuthProvider: step-up', () => {
  /** An endpoint guarded like the API's sensitive actions: a live session and a recent step-up. */
  const sensitive = () =>
    mock.get(apiUrl('/sensitive'), ({ request }) => {
      const session = requireSession(request);
      if (session instanceof Response) return session;
      return requireStepUp(session) ?? HttpResponse.json({ ok: true });
    });

  it('holds the request until the step-up succeeds, then retries it with the new access token', async () => {
    render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(sensitive());
    const before = getAccessToken();

    const request = http.get('/sensitive');
    await vi.waitFor(() => {
      expect(stepUpController.isOpen()).toBe(true);
    });
    // What the step-up dialog does: prove the identity, then release the held requests.
    // superadmin has two-step verification, so the API takes only a code.
    await tokenStrategy.stepUp({ code: DEMO_MFA_CODE });
    stepUpController.resolve();

    await expect(request).resolves.toMatchObject({ data: { ok: true } });
    expect(getAccessToken()).not.toBe(before);
    expect(stepUpController.isOpen()).toBe(false);
  });

  it('rejects the held request with the original error when the step-up is cancelled', async () => {
    const toast = vi.spyOn(notify, 'error');
    render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(sensitive());

    const request = http.get('/sensitive');
    await vi.waitFor(() => {
      expect(stepUpController.isOpen()).toBe(true);
    });
    stepUpController.cancel();

    await expect(request).rejects.toMatchObject({
      code: 'auth.step_up_required',
      status: 403,
      stepUpCancelled: true,
    });
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByText('Signed in as Sara Superadmin')).toBeInTheDocument();
  });

  it('releases a held request when another request finds the session replaced', async () => {
    render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(sensitive());

    const held = http.get('/sensitive');
    // Watched from the start: it rejects while the next lines are still waiting.
    const heldRejection = expect(held).rejects.toMatchObject({
      code: 'auth.step_up_required',
      status: 403,
    });
    await vi.waitFor(() => {
      expect(stepUpController.isOpen()).toBe(true);
    });
    signInMock('superadmin'); // signed in elsewhere while the step-up dialog is open

    await expect(http.get('/auth/me')).rejects.toMatchObject({ code: 'auth.session_replaced' });

    await heldRejection;
    expect(stepUpController.isOpen()).toBe(false);
    expect(await screen.findByText('Ended: replaced')).toBeInTheDocument();
  });

  it('releases a held request when the provider unmounts', async () => {
    const { unmount } = render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(sensitive());

    const held = http.get('/sensitive');
    const heldRejection = expect(held).rejects.toMatchObject({ code: 'auth.step_up_required' });
    await vi.waitFor(() => {
      expect(stepUpController.isOpen()).toBe(true);
    });
    unmount();

    await heldRejection;
    expect(stepUpController.isOpen()).toBe(false);
  });

  it('releases a held request when the session ends during the step-up', async () => {
    // The open step-up dialog is modal: it hides the page and blocks its pointer events, as for any
    // other way the session ends (another tab, a refused refresh), so the sign-out is clicked through it.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<Probe />, { auth: 'superadmin' });
    await screen.findByText('Signed in as Sara Superadmin');
    server.use(sensitive());

    const request = http.get('/sensitive');
    const rejection = expect(request).rejects.toMatchObject({ code: 'auth.step_up_required' });
    await vi.waitFor(() => {
      expect(stepUpController.isOpen()).toBe(true);
    });
    await user.click(screen.getByRole('button', { name: 'Log out', hidden: true }));

    await rejection;
    expect(stepUpController.isOpen()).toBe(false);
  });
});
