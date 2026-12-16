import axios, { AxiosError, AxiosHeaders } from 'axios';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { createLogger, type LogEntry } from '@/core/logger';
import { createRequestId } from '@/lib/id';
import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';

import { type HttpAuthAdapter, StepUpCancelledError } from './auth-bridge';
import { AppError, isStepUpCancelled } from './errors';
import { installInterceptors } from './interceptors';

const UUID = /^[0-9a-f-]{36}$/;

/**
 * An instance with its own logger at `debug` level and an in-memory transport, so what the
 * interceptors log can be asserted whatever VITE_LOG_LEVEL is.
 */
function setup(auth: HttpAuthAdapter | null) {
  const entries: LogEntry[] = [];
  const logger = createLogger({
    level: 'debug',
    transports: [{ name: 'memory', log: (entry) => entries.push(entry) }],
  });
  const instance = axios.create({ baseURL: apiUrl('/') });
  const notifyError = vi.fn();
  installInterceptors(instance, {
    getLocale: () => 'en',
    createRequestId,
    getHttpAuth: () => auth,
    logger,
    notifyError,
  });
  const serialisable = () =>
    JSON.stringify(entries.map(({ message, context, meta }) => ({ message, context, meta })));
  return { instance, entries, serialisable, notifyError };
}

function adapter(overrides: Partial<HttpAuthAdapter> = {}): HttpAuthAdapter {
  return {
    prepareRequest: (config) => config,
    refresh: () => Promise.resolve(),
    onSessionExpired: vi.fn(),
    ...overrides,
  };
}

describe('installInterceptors: 401 handling is logged', () => {
  it('logs a 401 that is still unauthorised after the refresh, at warn, with the request id', async () => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const auth = adapter();
    const { instance, entries, serialisable } = setup(auth);

    await expect(instance.get('/secure?token=s3cret')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    const warnings = entries.filter((entry) => entry.level === 'warn');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      message: 'HTTP request still unauthorised after refreshing the session',
      context: { status: 401, code: 'UNAUTHORIZED', method: 'get', url: '/secure' },
      meta: { requestId: expect.stringMatching(UUID) as unknown },
    });
    expect(serialisable()).not.toContain('s3cret');
    expect(auth.onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('logs why the session refresh failed, summarising the error instead of copying it', async () => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const requestConfig = {
      url: '/auth/refresh?token=s3cret',
      data: '{"password":"hunter2"}',
      headers: new AxiosHeaders({ Authorization: 'Bearer abc123' }),
    };
    const rawRefreshError = new AxiosError(
      'Request failed with status code 401',
      'ERR_BAD_REQUEST',
      requestConfig,
      undefined,
      { status: 401, statusText: '', data: {}, headers: {}, config: requestConfig },
    );
    const auth = adapter({ refresh: () => Promise.reject(rawRefreshError) });
    const { instance, entries, serialisable } = setup(auth);

    await expect(instance.get('/secure?token=s3cret')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    const warnings = entries.filter((entry) => entry.level === 'warn');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      message: 'HTTP session refresh failed',
      context: {
        status: 401,
        code: 'UNAUTHORIZED',
        method: 'get',
        url: '/secure',
        refreshError: {
          name: 'AppError',
          code: 'UNAUTHORIZED',
          cause: { name: 'AxiosError', code: 'ERR_BAD_REQUEST', status: 401 },
        },
      },
      meta: { requestId: expect.stringMatching(UUID) as unknown },
    });
    const logged = serialisable();
    for (const secret of ['s3cret', 'hunter2', 'abc123', 'Bearer']) {
      expect(logged).not.toContain(secret);
    }
    expect(auth.onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('logs every concurrent request whose shared refresh failed, each with its own request id', async () => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const { instance, entries } = setup(
      adapter({ refresh: () => Promise.reject(new Error('refresh token expired')) }),
    );

    const results = await Promise.allSettled([
      instance.get('/secure'),
      instance.get('/secure'),
      instance.get('/secure'),
    ]);

    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected', 'rejected']);
    const warnings = entries.filter((entry) => entry.level === 'warn');
    expect(warnings.map((entry) => entry.message)).toEqual([
      'HTTP session refresh failed',
      'HTTP session refresh failed',
      'HTTP session refresh failed',
    ]);
    expect(new Set(warnings.map((entry) => entry.meta.requestId)).size).toBe(3);
  });

  it('logs the 401 that triggers a refresh at debug, not as a failure', async () => {
    let authorised = false;
    server.use(
      mock.get(apiUrl('/secure'), () =>
        authorised ? HttpResponse.json({ ok: true }) : new HttpResponse(null, { status: 401 }),
      ),
    );
    const { instance, entries, serialisable } = setup(
      adapter({
        refresh: () => {
          authorised = true;
          return Promise.resolve();
        },
      }),
    );

    await instance.get('/secure?token=s3cret');

    const recovered = entries.find((entry) => entry.message.includes('refreshing the session'));
    expect(recovered).toMatchObject({
      level: 'debug',
      message: 'HTTP request unauthorised, retrying after refreshing the session',
      context: { status: 401, code: 'UNAUTHORIZED', method: 'get', url: '/secure' },
      meta: { requestId: expect.stringMatching(UUID) as unknown },
    });
    expect(entries.filter((entry) => entry.level === 'warn' || entry.level === 'error')).toEqual(
      [],
    );
    expect(serialisable()).not.toContain('s3cret');
  });

  it('still logs a 401 at warn when no auth adapter is registered', async () => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const { instance, entries } = setup(null);

    await expect(instance.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(entries.filter((entry) => entry.level === 'warn')).toMatchObject([
      {
        message: 'HTTP request failed',
        context: { status: 401, code: 'UNAUTHORIZED', url: '/secure' },
      },
    ]);
  });
});

describe('installInterceptors: a failed refresh', () => {
  const unauthorised = () =>
    mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 }));

  const transient: readonly (readonly [string, () => AppError])[] = [
    [
      'a network error',
      () => new AppError({ code: 'NETWORK_ERROR', message: 'Network Error', status: 0 }),
    ],
    [
      'a timeout',
      () => new AppError({ code: 'TIMEOUT', message: 'timeout of 30000ms exceeded', status: 0 }),
    ],
    [
      'a cancellation',
      () => new AppError({ code: 'CANCELLED', message: 'Request cancelled', status: 0 }),
    ],
    ['a 500', () => new AppError({ code: 'SERVER_ERROR', message: 'Server Error', status: 500 })],
    [
      'a 503 with its own code',
      () => new AppError({ code: 'MAINTENANCE', message: 'Down', status: 503 }),
    ],
  ];

  it.each(transient)(
    'keeps the session and rethrows %s, the reason the request failed',
    async (_name, makeError) => {
      server.use(unauthorised());
      const refreshError = makeError();
      const auth = adapter({ refresh: () => Promise.reject(refreshError) });
      const { instance } = setup(auth);

      await expect(instance.get('/secure')).rejects.toBe(refreshError);

      expect(auth.onSessionExpired).not.toHaveBeenCalled();
    },
  );

  it('normalises a raw transient error before rethrowing it', async () => {
    server.use(unauthorised());
    const auth = adapter({
      refresh: () => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK')),
    });
    const { instance } = setup(auth);

    await expect(instance.get('/secure')).rejects.toMatchObject({
      name: 'AppError',
      code: 'NETWORK_ERROR',
      status: 0,
    });

    expect(auth.onSessionExpired).not.toHaveBeenCalled();
  });

  it('logs a transient refresh failure once, at warn, summarised', async () => {
    server.use(unauthorised());
    const requestConfig = {
      url: '/auth/refresh?token=s3cret',
      data: '{"password":"hunter2"}',
      headers: new AxiosHeaders({ Authorization: 'Bearer abc123' }),
    };
    const auth = adapter({
      refresh: () => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK', requestConfig)),
    });
    const { instance, entries, serialisable } = setup(auth);

    await expect(instance.get('/secure?token=s3cret')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });

    expect(entries.filter((entry) => entry.level === 'warn')).toMatchObject([
      {
        message: 'HTTP session refresh failed',
        context: {
          status: 401,
          url: '/secure',
          refreshError: { name: 'AppError', code: 'NETWORK_ERROR' },
        },
      },
    ]);
    const logged = serialisable();
    for (const secret of ['s3cret', 'hunter2', 'abc123', 'Bearer']) {
      expect(logged).not.toContain(secret);
    }
  });

  it('keeps the session for every request that shared a transiently failing refresh', async () => {
    server.use(unauthorised());
    const auth = adapter({
      refresh: () =>
        Promise.reject(
          new AppError({ code: 'NETWORK_ERROR', message: 'Network Error', status: 0 }),
        ),
    });
    const { instance } = setup(auth);

    const results = await Promise.allSettled([instance.get('/secure'), instance.get('/secure')]);

    expect(results).toMatchObject([
      { status: 'rejected', reason: { code: 'NETWORK_ERROR' } },
      { status: 'rejected', reason: { code: 'NETWORK_ERROR' } },
    ]);
    expect(auth.onSessionExpired).not.toHaveBeenCalled();
  });

  it('toasts a transient connectivity failure like any other request, unless the request is silent', async () => {
    server.use(unauthorised());
    const refreshError = new AppError({
      code: 'NETWORK_ERROR',
      message: 'Network Error',
      status: 0,
    });
    const { instance, notifyError } = setup(
      adapter({ refresh: () => Promise.reject(refreshError) }),
    );

    await expect(instance.get('/secure', { silent: true })).rejects.toBe(refreshError);
    expect(notifyError).not.toHaveBeenCalled();

    await expect(instance.get('/secure')).rejects.toBe(refreshError);
    expect(notifyError).toHaveBeenCalledExactlyOnceWith(refreshError);
  });

  it.each([400, 401, 403])(
    'expires the session when the refresh is refused with a %i',
    async (status) => {
      server.use(unauthorised());
      const auth = adapter({
        refresh: () =>
          Promise.reject(new AppError({ code: 'REFRESH_REFUSED', message: 'No', status })),
      });
      const { instance } = setup(auth);

      await expect(instance.get('/secure')).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
        status: 401,
      });

      expect(auth.onSessionExpired).toHaveBeenCalledTimes(1);
    },
  );

  it('expires the session when the adapter itself throws something that is not an HTTP failure', async () => {
    server.use(unauthorised());
    const auth = adapter({ refresh: () => Promise.reject(new TypeError('adapter bug')) });
    const { instance } = setup(auth);

    await expect(instance.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(auth.onSessionExpired).toHaveBeenCalledTimes(1);
  });
});

describe('installInterceptors: a 401 from before the latest refresh', () => {
  it('is retried without starting a second refresh', async () => {
    const calls = { fast: 0, slow: 0 };
    // The slow handler answers only when told to, so the order is fixed instead of timed: the slow
    // request is sent first, the fast one is refreshed and retried, and only then does the slow 401 arrive.
    let releaseSlow: () => void = () => undefined;
    const slowAnswer = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    server.use(
      mock.get(apiUrl('/fast'), () => {
        calls.fast += 1;
        return calls.fast === 1
          ? new HttpResponse(null, { status: 401 })
          : HttpResponse.json({ ok: true });
      }),
      mock.get(apiUrl('/slow'), async () => {
        calls.slow += 1;
        if (calls.slow > 1) return HttpResponse.json({ ok: true });
        // Sent before the refresh, answered after it: this 401 belongs to the old session.
        await slowAnswer;
        return new HttpResponse(null, { status: 401 });
      }),
    );
    const refresh = vi.fn(() => Promise.resolve());
    const auth = adapter({ refresh });
    const { instance } = setup(auth);

    const slowRequest = instance.get('/slow');
    const fast = await instance.get('/fast'); // 401, refresh, retry: the refresh has completed
    expect(fast.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);

    releaseSlow();
    const slow = await slowRequest;

    expect(slow.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(calls.slow).toBe(2);
    expect(auth.onSessionExpired).not.toHaveBeenCalled();
  });

  it('refreshes again for a 401 from a request sent after the previous refresh completed', async () => {
    let serverSession = 1;
    let clientSession = 1;
    server.use(
      mock.get(apiUrl('/secure'), () =>
        clientSession === serverSession
          ? HttpResponse.json({ ok: true })
          : new HttpResponse(null, { status: 401 }),
      ),
    );
    const refresh = vi.fn(() => {
      clientSession = serverSession;
      return Promise.resolve();
    });
    const auth = adapter({ refresh });
    const { instance } = setup(auth);

    serverSession = 2; // the access cookie expires
    await expect(instance.get('/secure')).resolves.toMatchObject({ data: { ok: true } });
    serverSession = 3; // and expires again later
    await expect(instance.get('/secure')).resolves.toMatchObject({ data: { ok: true } });

    expect(refresh).toHaveBeenCalledTimes(2);
    expect(auth.onSessionExpired).not.toHaveBeenCalled();
  });
});

const problemBody = (status: number, code: string) =>
  HttpResponse.json({ status, code, title: code }, { status });

describe('installInterceptors: a dead session', () => {
  it.each(['auth.session_replaced', 'auth.session_not_active'])(
    'does not refresh on a dead-session 401 (%s)',
    async (code) => {
      server.use(mock.get(apiUrl('/secure'), () => problemBody(401, code)));
      const refresh = vi.fn(() => Promise.resolve());
      const auth = adapter({ refresh });
      const { instance, notifyError } = setup(auth);

      await expect(instance.get('/secure')).rejects.toMatchObject({ code, status: 401 });

      expect(refresh).not.toHaveBeenCalled();
      expect(auth.onSessionExpired).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ name: 'AppError', code }),
      );
      expect(notifyError).not.toHaveBeenCalled();
    },
  );

  it('ends the session at once even for a request that skips the refresh flow', async () => {
    server.use(
      mock.post(apiUrl('/auth/token/refresh'), () => problemBody(401, 'auth.session_replaced')),
    );
    const auth = adapter();
    const { instance } = setup(auth);

    await expect(
      instance.post('/auth/token/refresh', {}, { skipAuthRefresh: true, silent: true }),
    ).rejects.toMatchObject({ code: 'auth.session_replaced' });

    expect(auth.onSessionExpired).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'auth.session_replaced' }),
    );
  });

  it('ends the session without another refresh when the retried request finds it dead', async () => {
    let calls = 0;
    server.use(
      mock.get(apiUrl('/secure'), () => {
        calls += 1;
        return calls === 1
          ? new HttpResponse(null, { status: 401 })
          : problemBody(401, 'auth.session_replaced');
      }),
    );
    const refresh = vi.fn(() => Promise.resolve());
    const auth = adapter({ refresh });
    const { instance } = setup(auth);

    await expect(instance.get('/secure')).rejects.toMatchObject({
      code: 'auth.session_replaced',
    });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(calls).toBe(2);
    expect(auth.onSessionExpired).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'auth.session_replaced' }),
    );
  });

  it('passes the refresh answer as the cause when the refresh finds the session replaced', async () => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const replaced = new AppError({
      code: 'auth.session_replaced',
      message: 'Replaced',
      status: 401,
    });
    const auth = adapter({ refresh: () => Promise.reject(replaced) });
    const { instance } = setup(auth);

    await expect(instance.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(auth.onSessionExpired).toHaveBeenCalledExactlyOnceWith(replaced);
  });

  it('passes the 401 itself as the cause when an ordinary refresh is refused', async () => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const auth = adapter({
      refresh: () =>
        Promise.reject(
          new AppError({ code: 'auth.invalid_refresh_token', message: 'No', status: 401 }),
        ),
    });
    const { instance } = setup(auth);

    await expect(instance.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(auth.onSessionExpired).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'UNAUTHORIZED', status: 401 }),
    );
  });
});

describe('installInterceptors: a rate-limited or timed-out refresh', () => {
  it.each([408, 429])('keeps the session and rejects with the %i', async (status) => {
    server.use(mock.get(apiUrl('/secure'), () => new HttpResponse(null, { status: 401 })));
    const refreshError = new AppError({ code: `http.${String(status)}`, message: 'Later', status });
    const auth = adapter({ refresh: () => Promise.reject(refreshError) });
    const { instance } = setup(auth);

    await expect(instance.get('/secure')).rejects.toBe(refreshError);

    expect(auth.onSessionExpired).not.toHaveBeenCalled();
  });
});

describe('installInterceptors: step-up', () => {
  /** Answers 403 `auth.step_up_required` until `stepUp` has run, then 200. */
  function stepUpServer(path = '/sensitive') {
    const state = { steppedUp: false, calls: 0 };
    server.use(
      mock.get(apiUrl(path), () => {
        state.calls += 1;
        return state.steppedUp
          ? HttpResponse.json({ ok: true })
          : problemBody(403, 'auth.step_up_required');
      }),
    );
    return state;
  }

  it('step-up then retries once', async () => {
    const state = stepUpServer();
    const stepUp = vi.fn(() => {
      state.steppedUp = true;
      return Promise.resolve();
    });
    const { instance, notifyError } = setup(adapter({ stepUp }));

    await expect(instance.get('/sensitive')).resolves.toMatchObject({ data: { ok: true } });

    expect(stepUp).toHaveBeenCalledTimes(1);
    expect(state.calls).toBe(2);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('prepares the retry again, so it carries the credentials the step-up issued', async () => {
    let token = 'before';
    server.use(
      mock.get(apiUrl('/sensitive'), ({ request }) =>
        request.headers.get('authorization') === 'Bearer after'
          ? HttpResponse.json({ ok: true })
          : problemBody(403, 'auth.step_up_required'),
      ),
    );
    const { instance } = setup(
      adapter({
        prepareRequest: (config) => {
          config.headers.set('Authorization', `Bearer ${token}`);
          return config;
        },
        stepUp: () => {
          token = 'after';
          return Promise.resolve();
        },
      }),
    );

    await expect(instance.get('/sensitive')).resolves.toMatchObject({ data: { ok: true } });
  });

  it('parallel step-up answers share one stepUp call', async () => {
    const state = stepUpServer();
    let finish: () => void = () => undefined;
    const stepUp = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = () => {
            state.steppedUp = true;
            resolve();
          };
        }),
    );
    const { instance } = setup(adapter({ stepUp }));

    const requests = Promise.all([instance.get('/sensitive'), instance.get('/sensitive')]);
    await vi.waitFor(() => {
      expect(state.calls).toBe(2);
    });
    // Both 403s are in: let the interceptor reach the shared step-up before it completes.
    await new Promise((resolve) => setTimeout(resolve, 0));
    finish();
    const responses = await requests;

    expect(responses.map((response) => response.data as unknown)).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect(stepUp).toHaveBeenCalledTimes(1);
    expect(state.calls).toBe(4);
  });

  it('retries a 403 that arrives after the step-up completed, without asking again', async () => {
    const state = { steppedUp: false, slowCalls: 0 };
    let releaseSlow: () => void = () => undefined;
    const slowAnswer = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    server.use(
      mock.get(apiUrl('/fast'), () =>
        state.steppedUp
          ? HttpResponse.json({ ok: true })
          : problemBody(403, 'auth.step_up_required'),
      ),
      mock.get(apiUrl('/slow'), async () => {
        state.slowCalls += 1;
        if (state.slowCalls > 1) return HttpResponse.json({ ok: true });
        // Sent before the step-up, answered after it.
        await slowAnswer;
        return problemBody(403, 'auth.step_up_required');
      }),
    );
    const stepUp = vi.fn(() => {
      state.steppedUp = true;
      return Promise.resolve();
    });
    const { instance } = setup(adapter({ stepUp }));

    const slowRequest = instance.get('/slow');
    await expect(instance.get('/fast')).resolves.toMatchObject({ data: { ok: true } });
    releaseSlow();

    await expect(slowRequest).resolves.toMatchObject({ data: { ok: true } });
    expect(stepUp).toHaveBeenCalledTimes(1);
    expect(state.slowCalls).toBe(2);
  });

  it('cancelled step-up rejects with the original error and no toast', async () => {
    stepUpServer();
    const { instance, notifyError, entries } = setup(
      adapter({ stepUp: () => Promise.reject(new StepUpCancelledError()) }),
    );

    const failure: unknown = await instance.get('/sensitive').catch((error: unknown) => error);
    expect(failure).toMatchObject({
      name: 'AppError',
      code: 'auth.step_up_required',
      status: 403,
      stepUpCancelled: true,
    });
    // Marked, so the caches and the forms treat it as no error at all: the user chose to cancel.
    expect(isStepUpCancelled(failure)).toBe(true);

    expect(notifyError).not.toHaveBeenCalled();
    expect(entries.find((entry) => entry.message === 'HTTP step-up cancelled')).toMatchObject({
      level: 'debug',
      context: { code: 'auth.step_up_required', url: '/sensitive' },
    });
    expect(entries.filter((entry) => entry.level === 'warn' || entry.level === 'error')).toEqual(
      [],
    );
  });

  it('logs a step-up that failed for another reason at warn, and still throws the original 403', async () => {
    stepUpServer();
    const { instance, notifyError, entries } = setup(
      adapter({ stepUp: () => Promise.reject(new TypeError('dialog bug')) }),
    );

    const failure: unknown = await instance.get('/sensitive').catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: 'auth.step_up_required', status: 403 });
    // A fault is not the user's choice: it stays a normal error, which the caller shows.
    expect(isStepUpCancelled(failure)).toBe(false);

    expect(notifyError).not.toHaveBeenCalled();
    expect(entries.filter((entry) => entry.level === 'warn')).toMatchObject([
      {
        message: 'HTTP step-up failed',
        context: {
          code: 'auth.step_up_required',
          url: '/sensitive',
          stepUpError: { name: 'AppError', cause: { name: 'TypeError', message: 'dialog bug' } },
        },
      },
    ]);
  });

  it('asks again after a cancelled step-up, for the next request', async () => {
    const state = stepUpServer();
    const stepUp = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new StepUpCancelledError())
      .mockImplementationOnce(() => {
        state.steppedUp = true;
        return Promise.resolve();
      });
    const { instance } = setup(adapter({ stepUp }));

    await expect(instance.get('/sensitive')).rejects.toMatchObject({
      code: 'auth.step_up_required',
    });
    await expect(instance.get('/sensitive')).resolves.toMatchObject({ data: { ok: true } });

    expect(stepUp).toHaveBeenCalledTimes(2);
  });

  it('throws, without a second step-up or a toast, when the retry still needs one', async () => {
    const state = stepUpServer();
    const stepUp = vi.fn(() => Promise.resolve()); // never actually steps up
    const { instance, notifyError } = setup(adapter({ stepUp }));

    await expect(instance.get('/sensitive')).rejects.toMatchObject({
      code: 'auth.step_up_required',
    });

    expect(stepUp).toHaveBeenCalledTimes(1);
    expect(state.calls).toBe(2);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it.each(['/auth/step-up', 'auth/step-up'])(
    'never holds the step-up request itself (%s)',
    async (url) => {
      server.use(
        mock.post(apiUrl('/auth/step-up'), () => problemBody(403, 'auth.step_up_required')),
      );
      const stepUp = vi.fn(() => Promise.resolve());
      const { instance } = setup(adapter({ stepUp }));

      await expect(instance.post(url, {}, { silent: true })).rejects.toMatchObject({
        code: 'auth.step_up_required',
      });

      expect(stepUp).not.toHaveBeenCalled();
    },
  );

  it('never holds a request flagged as the step-up, whatever its URL', async () => {
    server.use(mock.post(apiUrl('/v2/reauth'), () => problemBody(403, 'auth.step_up_required')));
    const stepUp = vi.fn(() => Promise.resolve());
    const { instance } = setup(adapter({ stepUp }));

    await expect(
      instance.post('/v2/reauth', {}, { silent: true, _stepUpRequest: true }),
    ).rejects.toMatchObject({ code: 'auth.step_up_required' });

    expect(stepUp).not.toHaveBeenCalled();
  });

  it('throws the 403 when no step-up is registered, without a toast', async () => {
    stepUpServer();
    const { instance, notifyError } = setup(adapter());

    await expect(instance.get('/sensitive')).rejects.toMatchObject({
      code: 'auth.step_up_required',
    });

    expect(notifyError).not.toHaveBeenCalled();
  });
});

describe('installInterceptors: the global 403 toast', () => {
  it.each([
    ['an API code', () => problemBody(403, 'cloudverify.not_company_admin')],
    ['http.403', () => problemBody(403, 'http.403')],
    ['no body', () => new HttpResponse(null, { status: 403 })],
  ])('a plain 403 still toasts (%s)', async (_name, respond) => {
    server.use(mock.get(apiUrl('/admin'), respond));
    const { instance, notifyError } = setup(adapter());

    await expect(instance.get('/admin')).rejects.toMatchObject({ status: 403 });

    expect(notifyError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'AppError', status: 403 }),
    );
  });

  it('a silent 403 does not toast', async () => {
    server.use(mock.get(apiUrl('/admin'), () => problemBody(403, 'http.403')));
    const { instance, notifyError } = setup(adapter());

    await expect(instance.get('/admin', { silent: true })).rejects.toMatchObject({ status: 403 });

    expect(notifyError).not.toHaveBeenCalled();
  });
});
