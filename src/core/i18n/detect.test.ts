import { describe, expect, it } from 'vitest';

import { detectLocale, matchLocale } from './detect';

describe('matchLocale', () => {
  it.each([
    ['ms', 'ms'],
    ['ms-MY', 'ms'],
    ['zh-Hans', 'zh-Hans'],
    ['zh-hans', 'zh-Hans'],
    ['zh-CN', 'zh-Hans'],
    ['zh', 'zh-Hans'],
    ['en-GB', 'en'],
    ['fr', undefined],
    [42, undefined],
    ['EN-gb', 'en'],
    ['fr-FR', undefined],
    [null, undefined],
    // A saved value is not trusted to be a string: it comes from storage.
    ['', undefined],
    [123, undefined],
    [{ v: 'ms' }, undefined],
  ])('maps %j to %j', (tag, expected) => {
    expect(matchLocale(tag)).toBe(expected);
  });
});

describe('detectLocale', () => {
  it('prefers the saved choice, then the browser languages, then the default', () => {
    expect(detectLocale({ saved: 'ms', browser: ['en-US'], fallback: 'en' })).toBe('ms');
    expect(detectLocale({ saved: null, browser: ['fr-FR', 'ms-MY'], fallback: 'en' })).toBe('ms');
    expect(detectLocale({ saved: 'de', browser: ['fr'], fallback: 'en' })).toBe('en');
  });

  it('ignores a saved value that is not a string', () => {
    expect(detectLocale({ saved: { v: 'ms' }, browser: ['en-US'], fallback: 'ms' })).toBe('en');
  });
});
