import { describe, expect, it } from 'vitest';

import { dayRangeParams, isRangeInvalid } from './date-range';

describe('day range', () => {
  it('sends From as the local start of its day and To as the local end of its day', () => {
    const { from, to } = dayRangeParams('2026-12-09', '2026-12-10');
    expect(new Date(from ?? '').getTime()).toBe(new Date(2026, 11, 9, 0, 0, 0, 0).getTime());
    expect(new Date(to ?? '').getTime()).toBe(new Date(2026, 11, 10, 23, 59, 59, 999).getTime());
    expect(to).toMatch(/Z$/);
  });

  it('leaves out a missing or malformed day', () => {
    expect(dayRangeParams(undefined, undefined)).toEqual({});
    expect(dayRangeParams('nope', undefined)).toEqual({});
  });

  it('a To before From is invalid; the same day or a missing end is not', () => {
    expect(isRangeInvalid('2026-12-10', '2026-12-05')).toBe(true);
    expect(isRangeInvalid('2026-12-10', '2026-12-10')).toBe(false);
    expect(isRangeInvalid(undefined, '2026-12-05')).toBe(false);
  });
});
