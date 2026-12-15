import { http as mock, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerHttpAuth } from '@/core/api';
import { localStore, sessionStore, STORAGE_KEYS } from '@/core/storage';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { DEMO_EMAILS, DEMO_PASSWORD } from '@/mocks/fixtures/users';
import { server } from '@/mocks/server';
import { signInMock } from '@/mocks/session';

import { clearTokens, getAccessToken, getRefreshToken } from './token-store';
import { tokenStrategy } from './token-strategy';

const pathOf = (url: string) => new URL(url).pathname;

/** The paths of every request MSW sees, in order. */
function recordRequests(): string[] {
  const seen: string[] = [];
  server.events.on('request:start', ({ request }) => {
    seen.push(pathOf(request.url));
  });
  return seen;
}

/** The `X-Client-App` header of every request to `path`, which then goes on to the default handler. */
function captureClientApp(path: string): (string | null)[] {
  const seen: (string | null)[] = [];
  server.use(
    mock.post(apiUrl(path), ({ request }) => {
      seen.push(request.headers.get('x-client-app'));
      return undefined; // fall through to the mock API
    }),
  );
  return seen;
}

const signInAsStaff = () =>
  tokenStrategy.login({ email: DEMO_EMAILS.staff, password: DEMO_PASSWORD });

/** Everything in a browser storage, keys and values, as one string. */
const dump = (storage: Storage) =>
  Object.keys(storage)
    .map((key) => `${key}=${storage.getItem(key) ?? ''}`)
    .join('\n');

let unregister: () => void = () => undefined;

beforeEach(() => {
  clearTokens();
  // The provider registers the strategy with the HTTP layer; these tests call it on its own.
  unregister = registerHttpAuth({
    prepareRequest: (config) => tokenStrategy.prepareRequest(config),
    refresh: () => tokenStrategy.refresh(),
    onSessionExpired: () => undefined,
  });
});

afterEach(() => {
  unregister();
  server.events.removeAllListeners();
  clearTokens();
});

describe('tokenStrategy', () => {
  it('login returns signed-in and stores the refresh token in sessionStore only', async () => {
    const outcome = await signInAsStaff();

    expect(outcome).toEqual({
      kind: 'signed-in',
      user: expect.objectContaining({
        id: 'user-staff',
        name: 'Sam Staff',
        email: DEMO_EMAILS.staff,
        roles: ['Admin'],
        locale: 'en',
      }) as unknown,
    });
    const [session] = mockDb.sessions;
    expect(getRefreshToken()).toBe(session?.refreshToken);
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBe(session?.refreshToken);
    expect(getAccessToken()).toBe(session?.accessToken);
    // The access token stays in memory: no storage holds it, and localStorage holds no refresh token.
    expect(Object.keys(window.localStorage).filter((key) => /refresh/i.test(key))).toEqual([]);
    expect(dump(window.localStorage)).not.toContain(session?.refreshToken);
    expect(dump(window.localStorage)).not.toContain(session?.accessToken);
    expect(dump(window.sessionStorage)).not.toContain(session?.accessToken);
  });

  it('login sends X-Client-App: portal', async () => {
    const headers = captureClientApp('/auth/login');

    await signInAsStaff();

    expect(headers).toEqual(['portal']);
    expect(mockDb.sessions[0]?.app).toBe('portal');
  });

  it('login rejects wrong credentials with the API code and stores nothing', async () => {
    await expect(
      tokenStrategy.login({ email: DEMO_EMAILS.staff, password: 'wrong' }),
    ).rejects.toMatchObject({ name: 'AppError', status: 401, code: 'auth.invalid_credentials' });

    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('superadmin login returns kind mfa', async () => {
    const outcome = await tokenStrategy.login({
      email: DEMO_EMAILS.superadmin,
      password: DEMO_PASSWORD,
    });

    expect(outcome).toEqual({
      kind: 'mfa',
      challengeToken: 'challenge.user-superadmin',
      methods: ['totp', 'recovery_code'],
    });
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('verifyMfa signs in and remembers the device when asked', async () => {
    const headers = captureClientApp('/auth/mfa/verify');
    const challenge = await tokenStrategy.login({
      email: DEMO_EMAILS.superadmin,
      password: DEMO_PASSWORD,
    });
    if (challenge.kind !== 'mfa') throw new Error('expected an MFA challenge');

    const user = await tokenStrategy.verifyMfa({
      challengeToken: challenge.challengeToken,
      code: '123456',
      rememberDevice: true,
    });

    expect(user).toMatchObject({ id: 'user-superadmin', name: 'Sara Superadmin' });
    expect(headers).toEqual(['portal']);
    expect(getRefreshToken()).toBe(mockDb.sessions[0]?.refreshToken);
    expect(localStore.get(STORAGE_KEYS.trustedDevice)).toBe('trusted.user-superadmin');

    // The next sign-in on this browser sends the trusted-device token and skips the challenge.
    clearTokens();
    const again = await tokenStrategy.login({
      email: DEMO_EMAILS.superadmin,
      password: DEMO_PASSWORD,
    });
    expect(again).toMatchObject({ kind: 'signed-in', user: { id: 'user-superadmin' } });
  });

  it('verifyMfa without rememberDevice keeps no trusted-device token', async () => {
    const challenge = await tokenStrategy.login({
      email: DEMO_EMAILS.superadmin,
      password: DEMO_PASSWORD,
    });
    if (challenge.kind !== 'mfa') throw new Error('expected an MFA challenge');

    await tokenStrategy.verifyMfa({ challengeToken: challenge.challengeToken, code: '123456' });

    expect(localStore.get(STORAGE_KEYS.trustedDevice)).toBeNull();
  });

  it('fetchCurrentUser with no tokens returns null without a request', async () => {
    const requests = recordRequests();

    await expect(tokenStrategy.fetchCurrentUser()).resolves.toBeNull();

    expect(requests).toEqual([]);
  });

  it('fetchCurrentUser with only a stored refresh token refreshes first', async () => {
    const seeded = signInMock('staff').refreshToken;
    sessionStore.set(STORAGE_KEYS.refreshToken, seeded);
    const requests = recordRequests();

    const user = await tokenStrategy.fetchCurrentUser();

    expect(user).toMatchObject({ id: 'user-staff', name: 'Sam Staff' });
    expect(requests).toEqual([pathOf(apiUrl('/auth/token/refresh')), pathOf(apiUrl('/auth/me'))]);
    // The pair was rotated: the new refresh token is stored, the used one is gone.
    expect(getRefreshToken()).not.toBe(seeded);
    expect(getRefreshToken()).toBe(mockDb.sessions[0]?.refreshToken);
    expect(getAccessToken()).toBe(mockDb.sessions[0]?.accessToken);
  });

  it('fetchCurrentUser with a revoked refresh token returns null and clears it', async () => {
    const session = signInMock('staff');
    session.status = 'revoked';
    sessionStore.set(STORAGE_KEYS.refreshToken, session.refreshToken);
    const requests = recordRequests();

    await expect(tokenStrategy.fetchCurrentUser()).resolves.toBeNull();

    expect(requests).toEqual([pathOf(apiUrl('/auth/token/refresh'))]);
    expect(getRefreshToken()).toBeNull();
    expect(sessionStore.get(STORAGE_KEYS.refreshToken)).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it('fetchCurrentUser rejects on a transient refresh failure and keeps the refresh token', async () => {
    const seeded = signInMock('staff').refreshToken;
    sessionStore.set(STORAGE_KEYS.refreshToken, seeded);
    server.use(
      mock.post(apiUrl('/auth/token/refresh'), () =>
        HttpResponse.json({ code: 'http.503' }, { status: 503 }),
      ),
    );

    await expect(tokenStrategy.fetchCurrentUser()).rejects.toMatchObject({ status: 503 });

    expect(getRefreshToken()).toBe(seeded);
  });

  it('shares one refresh between concurrent callers, so the token is not reused', async () => {
    sessionStore.set(STORAGE_KEYS.refreshToken, signInMock('staff').refreshToken);
    const requests = recordRequests();

    const [first, second] = await Promise.all([
      tokenStrategy.fetchCurrentUser(),
      tokenStrategy.fetchCurrentUser(),
    ]);

    expect(first).toMatchObject({ id: 'user-staff' });
    expect(second).toMatchObject({ id: 'user-staff' });
    expect(requests.filter((path) => path === pathOf(apiUrl('/auth/token/refresh')))).toHaveLength(
      1,
    );
    expect(mockDb.sessions[0]?.status).toBe('active');
  });

  it('prepareRequest sends the access token as a bearer token', async () => {
    let authorization: string | null = 'unset';
    server.use(
      mock.get(apiUrl('/auth/me'), ({ request }) => {
        authorization = request.headers.get('authorization');
        return undefined;
      }),
    );
    await signInAsStaff();

    expect(authorization).toBe(`Bearer ${mockDb.sessions[0]?.accessToken ?? ''}`);
  });

  it('stepUp saves the new access token', async () => {
    await signInAsStaff();
    const before = getAccessToken();

    await tokenStrategy.stepUp({ password: DEMO_PASSWORD });

    expect(getAccessToken()).not.toBe(before);
    expect(getAccessToken()).toBe(mockDb.sessions[0]?.accessToken);
  });

  it('logout revokes the session and clears the tokens', async () => {
    await signInAsStaff();

    await tokenStrategy.logout();

    expect(mockDb.sessions[0]?.status).toBe('revoked');
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('logout clears tokens even when the request fails', async () => {
    await signInAsStaff();
    server.use(
      mock.post(apiUrl('/auth/logout'), () =>
        HttpResponse.json({ code: 'http.500' }, { status: 500 }),
      ),
    );

    await expect(tokenStrategy.logout()).rejects.toMatchObject({ status: 500 });

    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });
});
