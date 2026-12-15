import { describe, expect, it } from 'vitest';

import type { LoginResult, MfaVerifyResponse } from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { DEMO_EMAILS, DEMO_PASSWORD } from '@/mocks/fixtures/users';

const PORTAL = { 'content-type': 'application/json', 'x-client-app': 'portal' };

function post(path: string, body: unknown, headers: Record<string, string> = PORTAL) {
  return fetch(apiUrl(path), { method: 'POST', headers, body: JSON.stringify(body) });
}

const login = (email: string, extra: Record<string, unknown> = {}) =>
  post('/auth/login', { email, password: DEMO_PASSWORD, ...extra });

describe('auth mock handlers', () => {
  it('login without MFA returns tokens', async () => {
    const response = await login(DEMO_EMAILS.staff);
    const body = (await response.json()) as LoginResult;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      mfaRequired: false,
      challengeToken: null,
      challengeExpiresAt: null,
      methods: null,
    });
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.refreshToken).toEqual(expect.any(String));
    expect(body.sessionId).toEqual(expect.any(String));
  });

  it('rejects a wrong password with a problem+json 401', async () => {
    const response = await post('/auth/login', { email: DEMO_EMAILS.staff, password: 'nope' });

    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({
      code: 'auth.invalid_credentials',
      traceId: 'mock-trace',
    });
  });

  it('login of superadmin returns an MFA challenge', async () => {
    const response = await login(DEMO_EMAILS.superadmin);
    const body = (await response.json()) as LoginResult;

    expect(body).toMatchObject({
      mfaRequired: true,
      challengeToken: 'challenge.user-superadmin',
      methods: ['totp', 'recovery_code'],
      accessToken: null,
      accessTokenExpiresAt: null,
      refreshToken: null,
      refreshTokenExpiresAt: null,
      sessionId: null,
    });
  });

  it('mfa verify with 123456 returns tokens and, when remembered, a trusted-device token', async () => {
    const challenge = (await (await login(DEMO_EMAILS.superadmin)).json()) as LoginResult;
    const verified = await post('/auth/mfa/verify', {
      challengeToken: challenge.challengeToken,
      code: '123456',
      rememberDevice: true,
    });
    const body = (await verified.json()) as MfaVerifyResponse;

    expect(verified.status).toBe(200);
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.trustedDeviceToken).toBe('trusted.user-superadmin');

    // The trusted device skips the challenge on the next sign-in.
    const next = (await (
      await login(DEMO_EMAILS.superadmin, { trustedDeviceToken: body.trustedDeviceToken })
    ).json()) as LoginResult;
    expect(next.mfaRequired).toBe(false);
  });

  it('mfa verify rejects a wrong code', async () => {
    const response = await post('/auth/mfa/verify', {
      challengeToken: 'challenge.user-superadmin',
      code: '000000',
    });
    expect(response.status).toBe(401);
  });

  it('a second portal login replaces the first session', async () => {
    const first = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;
    await login(DEMO_EMAILS.staff);

    const me = await fetch(apiUrl('/auth/me'), {
      headers: { authorization: `Bearer ${first.accessToken}` },
    });

    expect(me.status).toBe(401);
    expect(await me.json()).toMatchObject({ code: 'auth.session_replaced' });
  });

  it('a login without the portal header does not replace other sessions', async () => {
    const first = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;
    await post(
      '/auth/login',
      { email: DEMO_EMAILS.staff, password: DEMO_PASSWORD },
      {
        'content-type': 'application/json',
      },
    );

    const me = await fetch(apiUrl('/auth/me'), {
      headers: { authorization: `Bearer ${first.accessToken}` },
    });
    expect(me.status).toBe(200);
  });

  it('a session from a login without the header survives a later portal login', async () => {
    const mobile = (await (
      await post(
        '/auth/login',
        { email: DEMO_EMAILS.staff, password: DEMO_PASSWORD },
        {
          'content-type': 'application/json',
        },
      )
    ).json()) as LoginResult;
    await login(DEMO_EMAILS.staff);

    const me = await fetch(apiUrl('/auth/me'), {
      headers: { authorization: `Bearer ${mobile.accessToken}` },
    });
    expect(me.status).toBe(200);
  });

  it('refresh rotates and rejects reuse', async () => {
    const first = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;

    const rotated = await post('/auth/token/refresh', { refreshToken: first.refreshToken });
    const next = (await rotated.json()) as LoginResult;
    expect(rotated.status).toBe(200);
    expect(next.refreshToken).not.toBe(first.refreshToken);
    expect(next.accessToken).not.toBe(first.accessToken);

    const reused = await post('/auth/token/refresh', { refreshToken: first.refreshToken });
    expect(reused.status).toBe(401);
    expect(await reused.json()).toMatchObject({ code: 'auth.refresh_token_reused' });

    // Reuse revokes the session, so even the newest tokens are dead.
    const me = await fetch(apiUrl('/auth/me'), {
      headers: { authorization: `Bearer ${next.accessToken}` },
    });
    expect(await me.json()).toMatchObject({ code: 'auth.session_not_active' });
  });

  it('GET /auth/me returns the profile and an ETag', async () => {
    const tokens = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;
    const me = await fetch(apiUrl('/auth/me'), {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });

    expect(me.headers.get('etag')).toBe('"me-1"');
    expect(await me.json()).toMatchObject({
      id: 'user-staff',
      email: DEMO_EMAILS.staff,
      emailConfirmed: true,
      displayName: 'Sam Staff',
      roles: ['Admin'],
      phoneNumber: null,
    });
  });

  it('PUT /auth/me with a stale If-Match is 412', async () => {
    const tokens = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;
    const put = (etag: string, displayName: string) =>
      fetch(apiUrl('/auth/me'), {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${tokens.accessToken}`,
          'content-type': 'application/json',
          'if-match': etag,
        },
        body: JSON.stringify({ displayName, locale: 'en', timeZone: 'Asia/Kuala_Lumpur' }),
      });

    const ok = await put('"me-1"', 'Sam Renamed');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('etag')).toBe('"me-2"');
    expect(await ok.json()).toMatchObject({ displayName: 'Sam Renamed' });

    const stale = await put('"me-1"', 'Again');
    expect(stale.status).toBe(412);
  });

  it('step-up needs the password or code and returns a new access token', async () => {
    const tokens = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;
    const auth = { ...PORTAL, authorization: `Bearer ${tokens.accessToken}` };

    // A wrong credential is a 400, as in the API: a 401 from step-up only ever means a dead access token.
    const bad = await post('/auth/step-up', { password: 'wrong' }, auth);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: 'auth.current_password_incorrect' });
    const badCode = await post('/auth/step-up', { code: '000000' }, auth);
    expect(badCode.status).toBe(400);
    expect(await badCode.json()).toMatchObject({ code: 'auth.invalid_mfa_code' });

    const ok = await post('/auth/step-up', { password: DEMO_PASSWORD }, auth);
    const body = (await ok.json()) as { accessToken: string; stepUpExpiresAt: string };
    expect(ok.status).toBe(200);
    expect(body.accessToken).not.toBe(tokens.accessToken);
    const ahead = new Date(body.stepUpExpiresAt).getTime() - Date.now();
    expect(ahead).toBeGreaterThan(9 * 60 * 1000);
    expect(ahead).toBeLessThanOrEqual(10 * 60 * 1000);
  });

  it('logout revokes the session', async () => {
    const tokens = (await (await login(DEMO_EMAILS.staff)).json()) as LoginResult;
    const auth = { ...PORTAL, authorization: `Bearer ${tokens.accessToken}` };

    expect((await post('/auth/logout', {}, auth)).status).toBe(204);

    const me = await fetch(apiUrl('/auth/me'), { headers: { authorization: auth.authorization } });
    expect(await me.json()).toMatchObject({ code: 'auth.session_not_active' });
  });

  it('answers the password and e-mail endpoints', async () => {
    expect((await post('/auth/password/forgot', { email: 'a@b.c' })).status).toBe(202);
    expect((await post('/auth/password/reset', { token: 'ok', newPassword: 'x' })).status).toBe(
      204,
    );
    const bad = await post('/auth/password/reset', { token: 'bad', newPassword: 'x' });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: 'auth.invalid_token' });
    expect((await post('/auth/email/confirm', { token: 'ok' })).status).toBe(204);
    expect((await post('/auth/email/confirm', { token: 'bad' })).status).toBe(400);
  });
});
