import { AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';

import { AppError } from './errors';
import {
  etagOf,
  newIdempotencyKey,
  shouldKeepIdempotencyKey,
  withIfMatch,
} from './request-helpers';

describe('request helpers', () => {
  it('withIfMatch sets the If-Match header', () => {
    expect(withIfMatch('"v1"').headers).toEqual({ 'If-Match': '"v1"' });
  });

  it('etagOf reads a plain object, whatever the header case', () => {
    expect(etagOf({ etag: '"v2"' })).toBe('"v2"');
    expect(etagOf({ ETag: '"v3"' })).toBe('"v3"');
    expect(etagOf({})).toBeUndefined();
    expect(etagOf(undefined)).toBeUndefined();
    expect(etagOf('nope')).toBeUndefined();
  });

  it('etagOf reads AxiosHeaders', () => {
    expect(etagOf(new AxiosHeaders({ ETag: '"v4"' }))).toBe('"v4"');
  });

  it('newIdempotencyKey gives a different key each time', () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });

  describe('shouldKeepIdempotencyKey', () => {
    const failed = (status: number, code = 'x.y') => new AppError({ code, message: 'm', status });

    it('keeps the key when the outcome is unknown', () => {
      expect(shouldKeepIdempotencyKey(failed(500))).toBe(true);
      expect(shouldKeepIdempotencyKey(failed(503))).toBe(true);
      expect(shouldKeepIdempotencyKey(failed(0))).toBe(true);
      expect(shouldKeepIdempotencyKey(new Error('Network Error'))).toBe(true);
    });

    it('keeps the key while the first request may still be running or the user should retry', () => {
      expect(shouldKeepIdempotencyKey(failed(409, 'idempotency.in_progress'))).toBe(true);
      expect(shouldKeepIdempotencyKey(failed(408))).toBe(true);
      expect(shouldKeepIdempotencyKey(failed(429))).toBe(true);
    });

    it('renews the key after a definite refusal', () => {
      expect(shouldKeepIdempotencyKey(failed(400, 'validation.failed'))).toBe(false);
      expect(shouldKeepIdempotencyKey(failed(409, 'cloudverify.company_code_taken'))).toBe(false);
      expect(shouldKeepIdempotencyKey(failed(422, 'idempotency.key_reused'))).toBe(false);
    });
  });
});
