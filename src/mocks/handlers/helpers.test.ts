import { describe, expect, it } from 'vitest';

import { preconditionFailed } from './helpers';

const withIfMatch = (value?: string): Request =>
  new Request('http://localhost/x', { headers: value ? { 'If-Match': value } : {} });

describe('preconditionFailed', () => {
  it('passes a matching ETag, `*` and no header', () => {
    expect(preconditionFailed(withIfMatch('"a-1"'), '"a-1"')).toBeNull();
    expect(preconditionFailed(withIfMatch('*'), '"a-1"')).toBeNull();
    expect(preconditionFailed(withIfMatch(), '"a-1"')).toBeNull();
  });

  it('answers 412 for a stale ETag', async () => {
    const response = preconditionFailed(withIfMatch('"a-0"'), '"a-1"');
    expect(response?.status).toBe(412);
    expect(((await response?.json()) as { code: string }).code).toBe(
      'concurrency.precondition_failed',
    );
  });
});
