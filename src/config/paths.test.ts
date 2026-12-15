import { matchPath } from 'react-router';
import { describe, expect, it } from 'vitest';

import { paths } from './paths';

describe('paths', () => {
  it('builds links', () => {
    expect(paths.dashboard()).toBe('/dashboard');
    expect(paths.login('/dashboard?page=2')).toBe('/login?returnTo=%2Fdashboard%3Fpage%3D2');
    expect(paths.login()).toBe('/login');
  });

  it('keeps every builder in sync with its route pattern', () => {
    const cases = [
      [paths.home, paths.home()],
      [paths.login, paths.login()],
      [paths.dashboard, paths.dashboard()],
      [paths.forbidden, paths.forbidden()],
    ] as const;
    for (const [builder, built] of cases) {
      expect(
        matchPath(builder.pattern, built.split('?')[0] ?? built),
        builder.pattern,
      ).not.toBeNull();
    }
  });

  describe('with hostile values', () => {
    it('keeps a return URL inside the query string', () => {
      expect(paths.login('//evil.com')).toBe('/login?returnTo=%2F%2Fevil.com');
    });

    it('always builds a same-origin path (leading slash, never protocol-relative)', () => {
      const built = [
        paths.home(),
        paths.login(),
        paths.login('//evil.com'),
        paths.login('https://evil.com'),
        paths.dashboard(),
        paths.forbidden(),
      ];
      for (const url of built) {
        expect(url.startsWith('/'), url).toBe(true);
        expect(url.startsWith('//'), url).toBe(false);
      }
    });
  });
});
