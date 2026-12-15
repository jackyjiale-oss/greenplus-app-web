import { delay, http, HttpResponse } from 'msw';
import { z } from 'zod';

import type {
  LoginResult,
  MeResponse,
  MfaVerifyResponse,
  StepUpResponse,
} from '@/api/generated/model';

import { apiUrl } from '../api-url';
import { mockDb, type MockProfile, type MockSession } from '../db';
import {
  DEMO_MFA_CODE,
  DEMO_PASSWORD,
  DEMO_RECOVERY_CODE,
  MOCK_USERS,
  type MockUser,
} from '../fixtures/users';
import { problem } from '../problem';
import {
  ACCESS_TOKEN_MS,
  expiresIn,
  inactiveSessionProblem,
  newAccessToken,
  newRefreshToken,
  REFRESH_TOKEN_MS,
  requireSession,
  startMockSession,
  STEP_UP_MS,
} from '../session';

const MFA_CODE = DEMO_MFA_CODE;
const RECOVERY_CODE = DEMO_RECOVERY_CODE;
const DEFAULT_LOCALE = 'en';
const DEFAULT_TIME_ZONE = 'Asia/Kuala_Lumpur';

const loginSchema = z.object({
  email: z.string(),
  password: z.string(),
  trustedDeviceToken: z.string().nullish(),
});
const mfaSchema = z.object({
  challengeToken: z.string(),
  code: z.string().nullish(),
  recoveryCode: z.string().nullish(),
  rememberDevice: z.boolean().nullish(),
});
const refreshSchema = z.object({ refreshToken: z.string() });
const stepUpSchema = z.object({
  password: z.string().nullish(),
  code: z.string().nullish(),
  recoveryCode: z.string().nullish(),
});
const profileSchema = z.object({
  displayName: z.string().min(1),
  locale: z.string(),
  timeZone: z.string(),
});
const changePasswordSchema = z.object({ currentPassword: z.string(), newPassword: z.string() });
const tokenSchema = z.looseObject({ token: z.string() });

const findUser = (id: string): MockUser | undefined => MOCK_USERS.find((user) => user.id === id);

/** Only a request that says it comes from the portal binds the session to it (and replaces the last one). */
const appOf = (request: Request): 'portal' | null =>
  request.headers.get('x-client-app') === 'portal' ? 'portal' : null;

const tokenFields = (session: MockSession) => ({
  accessToken: session.accessToken,
  accessTokenExpiresAt: expiresIn(ACCESS_TOKEN_MS),
  refreshToken: session.refreshToken,
  refreshTokenExpiresAt: expiresIn(REFRESH_TOKEN_MS),
  sessionId: session.id,
});

const profileOf = (user: MockUser): MockProfile =>
  mockDb.profiles[user.id] ?? {
    displayName: user.name,
    locale: DEFAULT_LOCALE,
    timeZone: DEFAULT_TIME_ZONE,
    version: 1,
  };

function meResponse(user: MockUser): MeResponse {
  const profile = profileOf(user);
  return {
    id: user.id,
    email: user.email,
    emailConfirmed: true,
    displayName: profile.displayName,
    locale: profile.locale,
    timeZone: profile.timeZone,
    roles: user.roles,
    permissions: [...user.permissions],
    phoneNumber: null,
    phoneNumberVerifiedAt: null,
  };
}

const etagOf = (user: MockUser): string => `"me-${profileOf(user).version}"`;

const invalidRequest = () => problem(400, 'http.400', 'The request is not valid.');

export const authHandlers = [
  http.post(apiUrl('/auth/login'), async ({ request }) => {
    await delay();
    const body = loginSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest();
    const user = MOCK_USERS.find(
      (candidate) =>
        candidate.email === body.data.email.trim().toLowerCase() &&
        candidate.password === body.data.password,
    );
    if (!user) return problem(401, 'auth.invalid_credentials', 'Email or password is wrong.');

    const trusted =
      body.data.trustedDeviceToken === `trusted.${user.id}` &&
      mockDb.trustedDevices.includes(body.data.trustedDeviceToken);
    if (user.mfaEnabled && !trusted) {
      const challenge: LoginResult = {
        mfaRequired: true,
        accessToken: null,
        accessTokenExpiresAt: null,
        refreshToken: null,
        refreshTokenExpiresAt: null,
        sessionId: null,
        challengeToken: `challenge.${user.id}`,
        challengeExpiresAt: expiresIn(5 * 60 * 1000),
        methods: ['totp', 'recovery_code'],
      };
      return HttpResponse.json(challenge);
    }

    const session = startMockSession(user.id, { app: appOf(request) });
    const result: LoginResult = {
      mfaRequired: false,
      ...tokenFields(session),
      challengeToken: null,
      challengeExpiresAt: null,
      methods: null,
    };
    return HttpResponse.json(result);
  }),

  http.post(apiUrl('/auth/mfa/verify'), async ({ request }) => {
    await delay();
    const body = mfaSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest();
    const user = body.data.challengeToken.startsWith('challenge.')
      ? findUser(body.data.challengeToken.slice('challenge.'.length))
      : undefined;
    if (!user) return problem(401, 'auth.invalid_challenge', 'The sign-in challenge is not valid.');
    if (body.data.code !== MFA_CODE && body.data.recoveryCode !== RECOVERY_CODE) {
      return problem(401, 'auth.invalid_mfa_code', 'The code is wrong.');
    }

    const session = startMockSession(user.id, { app: appOf(request) });
    let trustedDeviceToken: string | null = null;
    if (body.data.rememberDevice) {
      trustedDeviceToken = `trusted.${user.id}`;
      if (!mockDb.trustedDevices.includes(trustedDeviceToken)) {
        mockDb.trustedDevices.push(trustedDeviceToken);
      }
    }
    const result: MfaVerifyResponse = {
      ...tokenFields(session),
      trustedDeviceToken,
      trustedDeviceExpiresAt: trustedDeviceToken ? expiresIn(30 * 24 * 60 * 60 * 1000) : null,
    };
    return HttpResponse.json(result);
  }),

  http.post(apiUrl('/auth/token/refresh'), async ({ request }) => {
    await delay();
    const body = refreshSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest();
    const { refreshToken } = body.data;

    const reusedSessionId = mockDb.usedRefreshTokens[refreshToken];
    if (reusedSessionId) {
      const reused = mockDb.sessions.find((s) => s.id === reusedSessionId);
      if (reused?.status === 'active') reused.status = 'revoked';
      const dead = reused && inactiveSessionProblem(reused);
      if (dead && reused.status === 'replaced') return dead;
      return problem(401, 'auth.refresh_token_reused', 'This refresh token was already used.');
    }
    const session = mockDb.sessions.find((s) => s.refreshToken === refreshToken);
    if (!session) {
      return problem(401, 'auth.invalid_refresh_token', 'The refresh token is not valid.');
    }
    const dead = inactiveSessionProblem(session);
    if (dead) return dead;

    mockDb.usedRefreshTokens[session.refreshToken] = session.id;
    session.refreshToken = newRefreshToken();
    session.accessToken = newAccessToken();
    const result: LoginResult = {
      mfaRequired: false,
      ...tokenFields(session),
      challengeToken: null,
      challengeExpiresAt: null,
      methods: null,
    };
    return HttpResponse.json(result);
  }),

  http.get(apiUrl('/auth/me'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const user = findUser(session.userId);
    if (!user) return problem(401, 'http.401', 'Unauthorized');
    return HttpResponse.json(meResponse(user), { headers: { ETag: etagOf(user) } });
  }),

  http.put(apiUrl('/auth/me'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const user = findUser(session.userId);
    if (!user) return problem(401, 'http.401', 'Unauthorized');

    const ifMatch = request.headers.get('if-match');
    if (ifMatch && ifMatch !== etagOf(user)) {
      return problem(412, 'http.412', 'The profile changed since you loaded it.');
    }
    const body = profileSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return problem(400, 'http.400', 'The request is not valid.', {
        errors: { displayName: ['Display name is required.'] },
      });
    }
    mockDb.profiles[user.id] = { ...body.data, version: profileOf(user).version + 1 };
    return HttpResponse.json(meResponse(user), { headers: { ETag: etagOf(user) } });
  }),

  http.post(apiUrl('/auth/logout'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    session.status = 'revoked';
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(apiUrl('/auth/logout-all'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    for (const other of mockDb.sessions) {
      if (other.userId === session.userId) other.status = 'revoked';
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(apiUrl('/auth/step-up'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const body = stepUpSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest();
    const proven =
      body.data.password === DEMO_PASSWORD ||
      body.data.code === MFA_CODE ||
      body.data.recoveryCode === RECOVERY_CODE;
    // A wrong credential is a 400, as in the API: a 401 from step-up only means a dead access token.
    if (!proven && body.data.password != null) {
      return problem(400, 'auth.current_password_incorrect', 'The current password is wrong.');
    }
    if (!proven) return problem(400, 'auth.invalid_mfa_code', 'The code is wrong.');

    session.stepUpUntil = Date.now() + STEP_UP_MS;
    session.accessToken = newAccessToken();
    const result: StepUpResponse = {
      accessToken: session.accessToken,
      accessTokenExpiresAt: expiresIn(ACCESS_TOKEN_MS),
      stepUpExpiresAt: new Date(session.stepUpUntil).toISOString(),
    };
    return HttpResponse.json(result);
  }),

  http.post(apiUrl('/auth/password/change'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const user = findUser(session.userId);
    if (!user) return problem(401, 'http.401', 'Unauthorized');
    const body = changePasswordSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest();
    if (body.data.currentPassword !== user.password) {
      return problem(400, 'auth.current_password_incorrect', 'The current password is wrong.', {
        errors: { CurrentPassword: ['The current password is wrong.'] },
      });
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(apiUrl('/auth/password/forgot'), async () => {
    await delay();
    return new HttpResponse(null, { status: 202 });
  }),

  http.post(apiUrl('/auth/password/reset'), async ({ request }) => {
    await delay();
    const body = tokenSchema.safeParse(await request.json().catch(() => null));
    if (!body.success || body.data.token === 'bad') {
      return problem(400, 'auth.invalid_token', 'The link is invalid or has expired.');
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(apiUrl('/auth/email/confirm'), async ({ request }) => {
    await delay();
    const body = tokenSchema.safeParse(await request.json().catch(() => null));
    if (!body.success || body.data.token === 'bad') {
      return problem(400, 'auth.invalid_token', 'The link is invalid or has expired.');
    }
    return new HttpResponse(null, { status: 204 });
  }),
];
