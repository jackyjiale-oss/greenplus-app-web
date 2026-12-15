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

/** Starts a session. For the portal, the user's other active portal sessions become `replaced`. */
export function startMockSession(userId: string, { app }: { app: 'portal' | null }): MockSession {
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
    app,
  };
  mockDb.sessions.push(session);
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

export function requireStepUp(session: MockSession): Response | null {
  return session.stepUpUntil > Date.now()
    ? null
    : problem(403, 'auth.step_up_required', 'Confirm your identity to continue.');
}
