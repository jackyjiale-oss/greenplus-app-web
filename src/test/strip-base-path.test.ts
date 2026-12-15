import { describe, expect, it } from 'vitest';

import stripBasePath from '../../openapi/strip-base-path.cjs';

describe('stripBasePath (the Orval input transformer)', () => {
  it('removes the /api/v1 prefix from every path and keeps the other paths as they are', () => {
    const result = stripBasePath({
      openapi: '3.1.1',
      paths: { '/api/v1/auth/me': {}, '/.well-known/jwks.json': {} },
    });

    expect(Object.keys(result.paths ?? {})).toEqual(['/auth/me', '/.well-known/jwks.json']);
    expect(result.openapi).toBe('3.1.1');
  });

  it('keeps the path items untouched', () => {
    const item = { get: { operationId: 'GetCurrentUser' } };
    expect(stripBasePath({ paths: { '/api/v1/auth/me': item } }).paths?.['/auth/me']).toBe(item);
  });

  it('only strips a whole leading segment', () => {
    const result = stripBasePath({ paths: { '/api/v10/x': {}, '/api/v1': {} } });
    expect(Object.keys(result.paths ?? {})).toEqual(['/api/v10/x', '/']);
  });

  it('returns a spec without paths unchanged', () => {
    expect(stripBasePath({ openapi: '3.1.1' })).toEqual({ openapi: '3.1.1' });
  });
});
