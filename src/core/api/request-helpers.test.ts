import { AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';

import { etagOf, newIdempotencyKey, withIfMatch } from './request-helpers';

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
});
