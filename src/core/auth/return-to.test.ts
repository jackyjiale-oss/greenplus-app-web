import { describe, expect, it } from 'vitest';

import { safeReturnTo } from './return-to';

const fallback = '/home';
const withinConsole = (path: string) => path === '/console' || path.startsWith('/console/');
const outsideConsole = (path: string) => !withinConsole(path);

describe('safeReturnTo', () => {
  it.each([
    ['/items?page=2', '/items?page=2'],
    ['//evil.example', fallback],
    ['/\\evil.example', fallback],
    ['https://evil.example', fallback],
    [null, fallback],
    [undefined, fallback],
    ['', fallback],
    // Browsers drop tabs and line breaks inside a URL, so these become "//evil.example".
    ['/\t/evil.example', fallback],
    ['/\n/evil.example', fallback],
    ['/\r/evil.example', fallback],
    ['/\t\t/evil.example', fallback],
    ['/\t\\evil.example', fallback],
    // Encoded, they are only a path on this origin.
    ['/%09/evil.example', '/%09/evil.example'],
    ['/items?next=%2F%2Fevil.example', '/items?next=%2F%2Fevil.example'],
  ])('%j → %j', (input, expected) => {
    expect(safeReturnTo(input, { fallback })).toBe(expected);
  });

  it('rejects a path outside the portal', () => {
    expect(
      safeReturnTo('/console/users', { fallback: '/select-company', within: outsideConsole }),
    ).toBe('/select-company');
  });

  it('rejects a path that only reaches another portal once resolved', () => {
    expect(
      safeReturnTo('/c/../console/users', { fallback: '/select-company', within: outsideConsole }),
    ).toBe('/select-company');
  });

  it('keeps a path inside the portal', () => {
    expect(
      safeReturnTo('/c/company-a?tab=1', { fallback: '/select-company', within: outsideConsole }),
    ).toBe('/c/company-a?tab=1');
    expect(safeReturnTo('/console/users', { fallback: '/console', within: withinConsole })).toBe(
      '/console/users',
    );
  });

  it('still refuses off-site values when the portal check would accept them', () => {
    expect(safeReturnTo('//evil.example', { fallback, within: () => true })).toBe(fallback);
  });
});
