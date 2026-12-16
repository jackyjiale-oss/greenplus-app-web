import { AxiosError, AxiosHeaders, CanceledError, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';

import { i18n } from '@/core/i18n';
import { createRedactor } from '@/core/logger';
import { describeError } from '@/lib/describe-error';
import { HOSTILE_CAUSES, HOSTILE_VALUES } from '@/test/hostile-values';

import {
  AppError,
  getErrorMessage,
  getFieldErrors,
  isAppError,
  isStepUpCancelled,
  toAppError,
} from './errors';

const config = (): InternalAxiosRequestConfig => ({
  headers: new AxiosHeaders({ 'X-Request-Id': 'req-1' }),
});

function responseError(status: number, data: unknown, headers: Record<string, string> = {}) {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', config(), undefined, {
    status,
    statusText: '',
    data,
    headers,
    config: config(),
  });
}

describe('toAppError', () => {
  it('keeps AppErrors as they are', () => {
    const error = new AppError({ code: 'X', message: 'x', status: 400 });
    expect(toAppError(error)).toBe(error);
  });

  it('parses a ProblemDetails body', () => {
    const error = toAppError(
      responseError(403, {
        status: 403,
        code: 'cloudverify.not_company_admin',
        detail: 'Not allowed',
        traceId: 't-1',
        errors: { Email: ['Taken'] },
      }),
    );
    expect(error).toMatchObject({
      name: 'AppError',
      code: 'cloudverify.not_company_admin',
      status: 403,
      userMessage: 'Not allowed',
      traceId: 't-1',
      requestId: 'req-1',
    });
    expect(error.fieldErrors?.Email?.[0]).toBe('Taken');
  });

  it('reads Retry-After seconds', () => {
    const error = toAppError(responseError(429, {}, { 'retry-after': '12' }));
    expect(error.retryAfterSeconds).toBe(12);
    expect(getErrorMessage(error)).toContain('12');
  });

  it('reads a Retry-After HTTP date relative to now, never negative', () => {
    const future = new Date(Date.now() + 30_000).toUTCString();
    const seconds = toAppError(responseError(429, {}, { 'Retry-After': future })).retryAfterSeconds;
    expect(seconds).toBeGreaterThanOrEqual(28);
    expect(seconds).toBeLessThanOrEqual(30);
    const past = new Date(Date.now() - 60_000).toUTCString();
    expect(toAppError(responseError(429, {}, { 'retry-after': past })).retryAfterSeconds).toBe(0);
    expect(toAppError(responseError(429, {}, { 'retry-after': 'soon' })).retryAfterSeconds).toBe(
      undefined,
    );
  });

  it('rounds a fractional wait up and falls back without a Retry-After', () => {
    const fractional = new AppError({
      code: 'http.429',
      message: 'x',
      status: 429,
      retryAfterSeconds: 1.2,
    });
    expect(getErrorMessage(fractional)).toBe('Too many attempts. Try again in 2 seconds.');
    expect(getErrorMessage(responseError(429, {}))).toBe(
      'Too many requests. Please wait a moment and try again.',
    );
  });

  it('stale 412 message', () => {
    expect(getErrorMessage(responseError(412, { code: 'http.412' }))).toBe(
      'This record changed since you opened it. Reload to see the latest version.',
    );
  });

  it.each([
    ['a string status', { status: '403' }],
    ['a non-array field error', { errors: { Email: 'Taken', Name: ['Short'] } }],
    ['array params', { params: [] }],
  ])('keeps code and detail when the body has %s', (_name, extra) => {
    const error = toAppError(
      responseError(400, {
        code: 'validation.failed',
        detail: 'Check it',
        traceId: 't-9',
        ...extra,
      }),
    );
    expect(error).toMatchObject({
      code: 'validation.failed',
      userMessage: 'Check it',
      traceId: 't-9',
    });
    if ('errors' in extra) expect(error.fieldErrors).toEqual({ Name: ['Short'] });
  });

  it('shows at least one second for a zero Retry-After', () => {
    expect(getErrorMessage(responseError(429, {}, { 'retry-after': '0' }))).toBe(
      'Too many attempts. Try again in 1 seconds.',
    );
  });

  it('HTML 502 body', () => {
    const error = toAppError(responseError(502, '<html>'));
    expect(error.code).toBe('SERVER_ERROR');
    expect(getErrorMessage(error)).toBe('The server ran into a problem. Please try again later.');
  });

  it('empty 500 body', () => {
    const error = toAppError(responseError(500, ''));
    expect(error.code).toBe('SERVER_ERROR');
    expect(getErrorMessage(error)).toBe('The server ran into a problem. Please try again later.');
  });

  it('translated code wins over detail', () => {
    expect(
      getErrorMessage(
        responseError(401, { code: 'auth.invalid_credentials', detail: 'Server wording' }),
      ),
    ).toBe('Wrong email or password.');
  });

  it.each([400, 404, 422, 499])('keeps the body message of a %i as the user message', (status) => {
    const error = toAppError(responseError(status, { detail: 'Check the form' }));

    expect(error.userMessage).toBe('Check the form');
  });

  it.each([500, 503, 599])(
    'keeps the body message of a %i out of the user message (it is for logs only)',
    (status) => {
      const error = toAppError(
        responseError(status, { code: 'DB_DOWN', detail: 'pg: connection refused' }),
      );

      expect(error.userMessage).toBeUndefined();
      expect(error.message).toBe('pg: connection refused');
    },
  );

  it.each([
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [400, 'VALIDATION_ERROR'],
    [429, 'RATE_LIMITED'],
    [503, 'SERVER_ERROR'],
    [418, 'UNKNOWN'],
  ])('derives a code from status %i when the body has none', (status, code) => {
    expect(toAppError(responseError(status, 'Oops')).code).toBe(code);
  });

  it('recognises network errors, timeouts and cancellation', () => {
    expect(toAppError(new AxiosError('Network Error', 'ERR_NETWORK', config())).code).toBe(
      'NETWORK_ERROR',
    );
    expect(toAppError(new AxiosError('timeout', 'ETIMEDOUT', config())).code).toBe('TIMEOUT');
    expect(toAppError(new CanceledError()).code).toBe('CANCELLED');
  });

  it('wraps anything else as UNKNOWN', () => {
    expect(toAppError(new Error('Parse failed'))).toMatchObject({ code: 'UNKNOWN', status: 0 });
    expect(isAppError(toAppError('weird'))).toBe(true);
  });

  it('keeps the request (body, query token, credentials) out of logs and technical details', () => {
    const secrets = ['hunter2', 'Bearer', 'token=abc', 'a@b.c'];
    const requestConfig: InternalAxiosRequestConfig = {
      url: '/x?token=abc',
      data: '{"email":"a@b.c","password":"hunter2"}',
      headers: new AxiosHeaders({ Authorization: 'Bearer secret-jwt' }),
    };
    const error = toAppError(
      new AxiosError(
        'Request failed with status code 401',
        'ERR_BAD_REQUEST',
        requestConfig,
        undefined,
        {
          status: 401,
          statusText: '',
          data: {},
          headers: {},
          config: requestConfig,
        },
      ),
    );

    const logged = JSON.stringify(createRedactor()({ error }));
    const shown = describeError(error);

    for (const secret of secrets) {
      expect(logged).not.toContain(secret);
      expect(shown).not.toContain(secret);
    }
    expect(logged).toContain('ERR_BAD_REQUEST');
    expect(shown).toContain('Caused by: AxiosError: Request failed with status code 401');
  });
});

describe('getErrorMessage', () => {
  it('translates known codes', async () => {
    expect(getErrorMessage(responseError(403, {}))).toBe("You don't have permission to do that.");
    await i18n.changeLanguage('ms');
    expect(getErrorMessage(responseError(403, {}))).toBe(
      'Anda tidak mempunyai kebenaran untuk melakukannya.',
    );
  });

  it('prefers a translation for backend-specific codes, then the server message for 4xx', () => {
    expect(
      getErrorMessage(responseError(409, { code: 'ACCOUNT_FROZEN', detail: 'Account is frozen' })),
    ).toBe('Account is frozen');
  });

  it('never shows raw server messages for 5xx', () => {
    expect(
      getErrorMessage(responseError(500, { code: 'DB_DOWN', detail: 'pg: connection refused' })),
    ).toBe('The server ran into a problem. Please try again later.');
  });

  it.each([
    'constructor',
    'toString',
    '__proto__',
    'constructor.name',
    'constructor.prototype',
    'hasOwnProperty.length',
    'x.__proto__',
  ])('does not treat the server code %s as a translation key', (code) => {
    expect(getErrorMessage(responseError(400, { code, detail: 'Bad input' }))).toBe('Bad input');
  });
});

describe('getFieldErrors', () => {
  it('takes the first message of each field', () => {
    const error = toAppError(
      responseError(422, {
        errors: { Name: ['Taken', 'Too short'], Email: ['Invalid'], Empty: [] },
      }),
    );
    expect(getFieldErrors(error)).toEqual({ Name: 'Taken', Email: 'Invalid' });
    expect(getFieldErrors(new Error('x'))).toEqual({});
  });
});

describe('isStepUpCancelled', () => {
  it('is true only for an AppError marked as a cancelled step-up', () => {
    const marked = new AppError({
      code: 'auth.step_up_required',
      message: 'Confirm your identity to continue.',
      status: 403,
      stepUpCancelled: true,
    });
    const unmarked = new AppError({
      code: 'auth.step_up_required',
      message: 'Confirm your identity to continue.',
      status: 403,
    });

    expect(isStepUpCancelled(marked)).toBe(true);
    expect(marked.stepUpCancelled).toBe(true);
    expect(isStepUpCancelled(unmarked)).toBe(false);
    expect(isStepUpCancelled(new Error('x'))).toBe(false);
    expect(isStepUpCancelled({ stepUpCancelled: true })).toBe(false);
    expect(isStepUpCancelled(undefined)).toBe(false);
  });

  it.each(HOSTILE_VALUES)('does not throw for %s', (_name, make) => {
    expect(isStepUpCancelled(make())).toBe(false);
  });
});

describe('hostile thrown values', () => {
  it.each(HOSTILE_VALUES)('toAppError does not throw for %s', (_name, make) => {
    const value = make();
    const error = toAppError(value);

    expect(isAppError(error)).toBe(true);
    expect(error).toMatchObject({ name: 'AppError', code: 'UNKNOWN', status: 0 });
    expect(typeof error.message).toBe('string');
    expect(error.cause).toBe(value);
  });

  it.each(HOSTILE_VALUES)('getErrorMessage gives the generic message for %s', (_name, make) => {
    expect(getErrorMessage(make())).toBe('An unexpected error occurred. Please try again.');
  });

  it.each(HOSTILE_VALUES)('isAppError and getFieldErrors do not throw for %s', (_name, make) => {
    const value = make();

    expect(isAppError(value)).toBe(false);
    expect(getFieldErrors(value)).toEqual({});
  });

  it.each(HOSTILE_CAUSES)(
    'an AppError with %s is still described and redacted safely',
    (_name, make) => {
      const error = new AppError({ code: 'X', message: 'Wrapped', status: 500, cause: make() });

      expect(toAppError(error)).toBe(error);
      expect(describeError(error)).toContain('Wrapped');
      expect(() => createRedactor()({ error })).not.toThrow();
    },
  );
});
