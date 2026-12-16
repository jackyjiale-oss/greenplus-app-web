import type { Permission } from '@/config/permissions';

import { mockDb, type MockSession } from './db';
import { MOCK_USER_IDS, MOCK_USERS, type MockUserKey } from './fixtures/users';
import { problem } from './problem';

export const ACCESS_TOKEN_MS = 10 * 60 * 1000;
export const REFRESH_TOKEN_MS = 14 * 24 * 60 * 60 * 1000;
export const STEP_UP_MS = 10 * 60 * 1000;

let counter = 0;
const nextId = (): number => ++counter;

/** A fresh access token (every rotation and step-up gets a new one). */
export function newAccessToken(): string {
  return `access.${nextId()}`;
}

export function newRefreshToken(): string {
  return `refresh.${nextId()}`;
}

export const expiresIn = (ms: number): string => new Date(Date.now() + ms).toISOString();

const SEEDED_SESSIONS = [
  {
    deviceName: 'Safari on iPhone',
    ipAddress: '203.0.113.24',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    ageDays: 3,
  },
  {
    deviceName: 'Firefox on macOS',
    ipAddress: '198.51.100.7',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:128.0) Gecko/20100101 Firefox/128.0',
    ageDays: 6,
  },
] as const;

/** A short device name from a user agent, as the API derives one. */
export function deviceNameOf(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const browser = userAgent.includes('Edg/')
    ? 'Edge'
    : userAgent.includes('Firefox/')
      ? 'Firefox'
      : userAgent.includes('Chrome/')
        ? 'Chrome'
        : userAgent.includes('Safari/')
          ? 'Safari'
          : 'Browser';
  const os = userAgent.includes('Windows')
    ? 'Windows'
    : userAgent.includes('Mac OS X')
      ? 'macOS'
      : userAgent.includes('Android')
        ? 'Android'
        : userAgent.includes('Linux')
          ? 'Linux'
          : null;
  return os ? `${browser} on ${os}` : browser;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Gives a demo user two other active sessions (not bound to the portal, so a portal sign-in never replaces
 * them), once, so the Sessions list has rows to revoke. They come after the user's own session in the list.
 */
function seedOtherSessions(userId: string): void {
  const marker = `session-seed-${userId}-`;
  if (mockDb.sessions.some((s) => s.id.startsWith(marker))) return;
  SEEDED_SESSIONS.forEach((seed, index) => {
    const created = Date.now() - seed.ageDays * DAY_MS;
    mockDb.sessions.push({
      id: `${marker}${String(index + 1)}`,
      userId,
      accessToken: `seed-access.${userId}.${String(index + 1)}`,
      refreshToken: `seed-refresh.${userId}.${String(index + 1)}`,
      status: 'active',
      stepUpUntil: 0,
      stepUpWithCode: false,
      app: null,
      deviceName: seed.deviceName,
      ipAddress: seed.ipAddress,
      userAgent: seed.userAgent,
      createdAt: new Date(created).toISOString(),
      lastSeenAt: new Date(Date.now() - (index + 1) * 5 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(created + 14 * DAY_MS).toISOString(),
    });
  });
}

/** Starts a session. For the portal, the user's other active portal sessions become `replaced`. */
export function startMockSession(
  userId: string,
  { app, userAgent = null }: { app: 'portal' | null; userAgent?: string | null },
): MockSession {
  if (app === 'portal') {
    for (const other of mockDb.sessions) {
      if (other.userId === userId && other.app === 'portal' && other.status === 'active') {
        other.status = 'replaced';
      }
    }
  }
  const session: MockSession = {
    id: `session-${nextId()}`,
    userId,
    accessToken: newAccessToken(),
    refreshToken: newRefreshToken(),
    status: 'active',
    stepUpUntil: 0,
    stepUpWithCode: false,
    app,
    deviceName: deviceNameOf(userAgent),
    ipAddress: '192.0.2.10',
    userAgent,
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    expiresAt: expiresIn(REFRESH_TOKEN_MS),
  };
  mockDb.sessions.push(session);
  seedOtherSessions(userId);
  return session;
}

/** Signs a demo user in to the portal, as `POST /auth/login` does. For tests and the render helper. */
export function signInMock(key: MockUserKey): MockSession {
  return startMockSession(MOCK_USER_IDS[key], { app: 'portal' });
}

/** The 401 for a session that is not active, or null when it is. */
export function inactiveSessionProblem(session: MockSession): Response | null {
  if (session.status === 'replaced') {
    return problem(401, 'auth.session_replaced', 'This account signed in somewhere else.');
  }
  if (session.status === 'revoked') {
    return problem(401, 'auth.session_not_active', 'This session is no longer active.');
  }
  return null;
}

/** The session behind the request's bearer token, or the 401 the API would answer with. */
export function requireSession(request: Request): MockSession | Response {
  const header = request.headers.get('authorization') ?? '';
  const token = /^Bearer (.+)$/i.exec(header)?.[1];
  const session = token ? mockDb.sessions.find((s) => s.accessToken === token) : undefined;
  if (!session) return problem(401, 'http.401', 'Unauthorized');
  return inactiveSessionProblem(session) ?? session;
}

export function requirePermission(session: MockSession, permission: Permission): Response | null {
  const user = MOCK_USERS.find((u) => u.id === session.userId);
  return user?.permissions.includes(permission) ? null : problem(403, 'http.403', 'Forbidden');
}

/** Whether the user has a confirmed MFA method now (it changes as methods are confirmed or removed). */
export function hasConfirmedMfa(userId: string): boolean {
  return (mockDb.mfaMethods[userId] ?? []).some((method) => method.confirmed);
}

/**
 * The API's step-up rule (`StepUpPolicy`): a step-up less than `STEP_UP_MS` old, and, for an account with a
 * confirmed MFA method, one that proved a code. Otherwise 403 `auth.step_up_required`. Unlike the API, a
 * fresh sign-in never counts: every sensitive action in the mocks asks for the dialog.
 */
export function requireStepUp(session: MockSession): Response | null {
  const fresh = session.stepUpUntil > Date.now();
  const strongEnough = session.stepUpWithCode || !hasConfirmedMfa(session.userId);
  return fresh && strongEnough
    ? null
    : problem(403, 'auth.step_up_required', 'Confirm your identity to continue.');
}
