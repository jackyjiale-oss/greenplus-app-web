import { delay, http, HttpResponse } from 'msw';
import { z } from 'zod';

import type {
  LoginResult,
  SessionResponse,
  TrustedDeviceResponse,
  MeResponse,
  MfaMethodsResponse,
  MfaVerifyResponse,
  RecoveryCodesResponse,
  StepUpResponse,
  TotpSetupResponse,
} from '@/api/generated/model';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb, type MockProfile, type MockSession, type MockTrustedDevice } from '../db';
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
  deviceNameOf,
  expiresIn,
  hasConfirmedMfa,
  inactiveSessionProblem,
  newAccessToken,
  newRefreshToken,
  REFRESH_TOKEN_MS,
  requireSession,
  requireStepUp,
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

const setUpTotpSchema = z.object({ label: z.string().nullish() });
const confirmTotpSchema = z.object({ code: z.string() });

const MOCK_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';
const RECOVERY_CODE_COUNT = 10;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let mfaCounter = 0;

/** Ten codes shaped `XXXX-XXXX`, different on every call. */
function newRecoveryCodes(): string[] {
  const group = () =>
    Array.from(
      { length: 4 },
      () => RECOVERY_ALPHABET[Math.floor(Math.random() * RECOVERY_ALPHABET.length)],
    ).join('');
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => `${group()}-${group()}`);
}

const findUser = (id: string): MockUser | undefined => MOCK_USERS.find((user) => user.id === id);

/** Only a request that says it comes from the portal binds the session to it (and replaces the last one). */
const appOf = (request: Request): 'portal' | null =>
  request.headers.get('x-client-app') === 'portal' ? 'portal' : null;

const userAgentOf = (request: Request): string | null => request.headers.get('user-agent');

const TRUSTED_DEVICE_MS = 30 * 24 * 60 * 60 * 1000;

const toSessionResponse = (session: MockSession, current: MockSession): SessionResponse => ({
  id: session.id,
  deviceName: session.deviceName,
  ipAddress: session.ipAddress,
  userAgent: session.userAgent,
  createdAt: session.createdAt,
  lastSeenAt: session.lastSeenAt,
  expiresAt: session.expiresAt,
  isCurrent: session.id === current.id,
});

const toTrustedDeviceResponse = (device: MockTrustedDevice): TrustedDeviceResponse => ({
  id: device.id,
  deviceName: device.deviceName,
  userAgent: device.userAgent,
  createdAt: device.createdAt,
  expiresAt: device.expiresAt,
  lastUsedAt: device.lastUsedAt,
});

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

export function meResponse(user: MockUser): MeResponse {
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

    const trustedDevice = mockDb.trustedDevices.find(
      (device) => device.userId === user.id && device.token === body.data.trustedDeviceToken,
    );
    if (user.mfaEnabled && !trustedDevice) {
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

    if (trustedDevice) trustedDevice.lastUsedAt = new Date().toISOString();
    const session = startMockSession(user.id, {
      app: appOf(request),
      userAgent: userAgentOf(request),
    });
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

    const userAgent = userAgentOf(request);
    const session = startMockSession(user.id, { app: appOf(request), userAgent });
    let trustedDeviceToken: string | null = null;
    if (body.data.rememberDevice) {
      const token = `trusted.${user.id}`;
      trustedDeviceToken = token;
      if (!mockDb.trustedDevices.some((device) => device.token === token)) {
        mockDb.trustedDevices.push({
          id: `device-${session.id}`,
          userId: user.id,
          token,
          deviceName: deviceNameOf(userAgent),
          userAgent,
          createdAt: new Date().toISOString(),
          expiresAt: expiresIn(TRUSTED_DEVICE_MS),
          lastUsedAt: null,
        });
      }
    }
    const result: MfaVerifyResponse = {
      ...tokenFields(session),
      trustedDeviceToken,
      trustedDeviceExpiresAt: trustedDeviceToken ? expiresIn(TRUSTED_DEVICE_MS) : null,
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

  http.get(apiUrl('/auth/sessions'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const own = mockDb.sessions
      .filter((other) => other.userId === session.userId && other.status === 'active')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((other) => toSessionResponse(other, session));
    return HttpResponse.json(cursorPage(own, new URL(request.url)));
  }),

  http.delete(apiUrl('/auth/sessions/:id'), async ({ request, params }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const target = mockDb.sessions.find(
      (other) =>
        other.id === params.id && other.userId === session.userId && other.status === 'active',
    );
    if (!target) return problem(404, 'http.404', 'Not found.');
    target.status = 'revoked';
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(apiUrl('/auth/trusted-devices'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const own = mockDb.trustedDevices
      .filter((device) => device.userId === session.userId)
      .map(toTrustedDeviceResponse);
    return HttpResponse.json(cursorPage(own, new URL(request.url)));
  }),

  http.delete(apiUrl('/auth/trusted-devices/:id'), async ({ request, params }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const index = mockDb.trustedDevices.findIndex(
      (device) => device.id === params.id && device.userId === session.userId,
    );
    if (index < 0) return problem(404, 'http.404', 'Not found.');
    mockDb.trustedDevices.splice(index, 1);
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
    // The factor must be the strongest the account has, as in the API: a code for an account with a
    // confirmed MFA method, the password for one without. Checked before the credential, and not counted.
    const withCode = body.data.code != null || body.data.recoveryCode != null;
    const mfa = hasConfirmedMfa(session.userId);
    if (mfa && !withCode) {
      return problem(
        400,
        'auth.step_up_method_not_allowed',
        'This account must confirm with a verification code.',
      );
    }
    if (!mfa && withCode) {
      return problem(
        400,
        'auth.step_up_method_not_allowed',
        'This account must confirm with its password.',
      );
    }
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
    session.stepUpWithCode = withCode;
    session.accessToken = newAccessToken();
    const result: StepUpResponse = {
      accessToken: session.accessToken,
      accessTokenExpiresAt: expiresIn(ACCESS_TOKEN_MS),
      stepUpExpiresAt: new Date(session.stepUpUntil).toISOString(),
    };
    return HttpResponse.json(result);
  }),

  http.get(apiUrl('/auth/mfa/methods'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const methods = mockDb.mfaMethods[session.userId] ?? [];
    const confirmed = methods.some((method) => method.confirmed);
    const result: MfaMethodsResponse = {
      enabled: confirmed,
      recoveryCodesRemaining: confirmed ? RECOVERY_CODE_COUNT : 0,
      methods,
    };
    return HttpResponse.json(result);
  }),

  http.post(apiUrl('/auth/mfa/totp/setup'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const stepUp = requireStepUp(session);
    if (stepUp) return stepUp;
    const user = findUser(session.userId);
    if (!user) return problem(401, 'http.401', 'Unauthorized');
    const body = setUpTotpSchema.safeParse(await request.json().catch(() => ({})));

    const id = `mfa-${++mfaCounter}`;
    mockDb.mfaMethods[user.id] = [
      ...(mockDb.mfaMethods[user.id] ?? []),
      {
        id,
        type: 'Totp',
        label: body.success && body.data.label ? body.data.label : 'Authenticator app',
        confirmed: false,
        createdAt: new Date().toISOString(),
        confirmedAt: null,
        lastUsedAt: null,
      },
    ];
    const result: TotpSetupResponse = {
      methodId: id,
      secret: MOCK_TOTP_SECRET,
      otpAuthUri: `otpauth://totp/GreenPlus:${user.email}?secret=${MOCK_TOTP_SECRET}&issuer=GreenPlus`,
    };
    return HttpResponse.json(result);
  }),

  http.post(apiUrl('/auth/mfa/totp/confirm'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    // Like the API, the confirmation needs a fresh step-up too, checked first.
    const stepUp = requireStepUp(session);
    if (stepUp) return stepUp;
    const body = confirmTotpSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest();
    const methods = mockDb.mfaMethods[session.userId] ?? [];
    const pending = methods.find((method) => !method.confirmed);
    if (!pending) return problem(400, 'auth.mfa_setup_not_started', 'Start the setup first.');
    if (body.data.code !== MFA_CODE) {
      return problem(400, 'auth.invalid_mfa_code', 'The code is wrong.');
    }
    mockDb.mfaMethods[session.userId] = methods.map((method) =>
      method.id === pending.id
        ? { ...method, confirmed: true, confirmedAt: new Date().toISOString() }
        : method,
    );
    const result: RecoveryCodesResponse = { recoveryCodes: newRecoveryCodes() };
    return HttpResponse.json(result);
  }),

  http.delete(apiUrl('/auth/mfa/methods/:id'), async ({ request, params }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const stepUp = requireStepUp(session);
    if (stepUp) return stepUp;
    const methods = mockDb.mfaMethods[session.userId] ?? [];
    if (!methods.some((method) => method.id === params.id)) {
      return problem(404, 'http.404', 'Not found.');
    }
    mockDb.mfaMethods[session.userId] = methods.filter((method) => method.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(apiUrl('/auth/mfa/recovery-codes/regenerate'), async ({ request }) => {
    await delay();
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const stepUp = requireStepUp(session);
    if (stepUp) return stepUp;
    const result: RecoveryCodesResponse = { recoveryCodes: newRecoveryCodes() };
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
    // An account with a confirmed MFA method steps up with a code first, before the current password is
    // checked (the API's D11). A password-only account's current password is its re-verification.
    if (hasConfirmedMfa(user.id)) {
      const stepUp = requireStepUp(session);
      if (stepUp) return stepUp;
    }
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
