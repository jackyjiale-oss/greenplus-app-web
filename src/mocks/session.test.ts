import { describe, expect, it } from 'vitest';

import { mockDb } from './db';
import { requireStepUp, signInMock } from './session';

describe('requireStepUp', () => {
  it('is 403 auth.step_up_required before a step-up and passes after it', async () => {
    const session = signInMock('staff');
    const denied = requireStepUp(session);
    expect(denied?.status).toBe(403);
    expect(await denied?.json()).toMatchObject({ code: 'auth.step_up_required' });

    session.stepUpUntil = Date.now() + 60_000;
    expect(requireStepUp(session)).toBeNull();
    expect(mockDb.sessions.filter((other) => other.app === 'portal')).toHaveLength(1);
  });

  it('needs a code step-up for an account with a confirmed MFA method', () => {
    const session = signInMock('superadmin');
    session.stepUpUntil = Date.now() + 60_000;
    expect(requireStepUp(session)?.status).toBe(403);

    session.stepUpWithCode = true;
    expect(requireStepUp(session)).toBeNull();
  });
});
