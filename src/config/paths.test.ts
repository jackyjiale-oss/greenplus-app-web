import { matchPath } from 'react-router';
import { describe, expect, it } from 'vitest';

import { paths } from './paths';

describe('paths', () => {
  it('builds links', () => {
    expect(paths.home()).toBe('/');
    expect(paths.public.forgotPassword()).toBe('/forgot-password');
    expect(paths.public.resetPassword()).toBe('/reset-password');
    expect(paths.public.confirmEmail()).toBe('/confirm-email');
    expect(paths.company.selectCompany()).toBe('/select-company');
    expect(paths.company.home('company-a')).toBe('/c/company-a');
    expect(paths.company.account('company-a')).toBe('/c/company-a/account');
    expect(paths.console.home()).toBe('/console');
    expect(paths.console.account()).toBe('/console/account');
    expect(paths.company.login('/c/company-a?tab=1')).toBe(
      '/login?returnTo=%2Fc%2Fcompany-a%3Ftab%3D1',
    );
    expect(paths.company.login()).toBe('/login');
    expect(paths.console.login('/console/users')).toBe(
      '/console/login?returnTo=%2Fconsole%2Fusers',
    );
    expect(paths.console.login()).toBe('/console/login');
    expect(paths.console.companyMember('company-a', 'member a/1')).toBe(
      '/console/companies/company-a/members/member%20a%2F1',
    );
  });

  it('keeps every builder in sync with its route pattern', () => {
    const cases = [
      [paths.home, paths.home()],
      [paths.public.forgotPassword, paths.public.forgotPassword()],
      [paths.public.resetPassword, paths.public.resetPassword()],
      [paths.public.confirmEmail, paths.public.confirmEmail()],
      [paths.company.login, paths.company.login()],
      [paths.company.selectCompany, paths.company.selectCompany()],
      [paths.company.home, paths.company.home('company-a')],
      [paths.company.account, paths.company.account('company-a')],
      [paths.console.login, paths.console.login()],
      [paths.console.home, paths.console.home()],
      [paths.console.account, paths.console.account()],
      [paths.console.companyMembers, paths.console.companyMembers('company-a')],
      [paths.console.companyMember, paths.console.companyMember('company-a', 'member-1')],
      [paths.console.companyDevices, paths.console.companyDevices('company-a', 'Approved')],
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
      expect(paths.company.login('//evil.com')).toBe('/login?returnTo=%2F%2Fevil.com');
      expect(paths.console.login('//evil.com')).toBe('/console/login?returnTo=%2F%2Fevil.com');
    });

    it('keeps a company id inside its path segment', () => {
      expect(paths.company.home('../x/y')).toBe('/c/..%2Fx%2Fy');
    });

    it('always builds a same-origin path (leading slash, never protocol-relative)', () => {
      const built = [
        paths.home(),
        paths.company.login(),
        paths.company.login('https://evil.com'),
        paths.console.login(),
        paths.console.login('//evil.com'),
        paths.company.home('//evil.com'),
        paths.console.home(),
      ];
      for (const url of built) {
        expect(url.startsWith('/'), url).toBe(true);
        expect(url.startsWith('//'), url).toBe(false);
      }
    });
  });
});
