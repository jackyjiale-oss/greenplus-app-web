import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

/**
 * Mirrors the demo accounts in src/mocks/fixtures/users.ts (mock API only). e2e/ cannot import from src/, so
 * `src/test/e2e-fixtures.guard.test.ts` fails when the two drift apart.
 */
export const ACCOUNTS = {
  superadmin: { email: 'superadmin@example.com', password: 'demo1234' },
  staff: { email: 'staff@example.com', password: 'demo1234' },
  companyadmin: { email: 'companyadmin@example.com', password: 'demo1234' },
  user: { email: 'user@example.com', password: 'demo1234' },
} as const;

export type AccountName = keyof typeof ACCOUNTS;

/** The authenticator code the mock API accepts for superadmin, the demo account with MFA on. */
export const DEMO_MFA_CODE = '123456';

/** Each account's own sign-in page: staff accounts use the console, the others the company portal. */
export const LOGIN_PATHS: Record<AccountName, string> = {
  superadmin: '/console/login',
  staff: '/console/login',
  companyadmin: '/login',
  user: '/login',
};

/**
 * Opens `from` and signs in there, with the MFA step for superadmin. `from` is a login page, or a page behind one:
 * its guard sends the visitor to that login page and, once signed in, back to it.
 *
 * The session lives in memory and in this tab's sessionStorage, and the mock API forgets every session on a full
 * page load. So after signing in, move with the app's own links and menus: `page.goto()` or `page.reload()`
 * signs the user out. To test a page directly, pass it as `from`.
 */
export async function signIn(
  page: Page,
  account: AccountName = 'staff',
  from: string = LOGIN_PATHS[account],
): Promise<void> {
  await page.goto(from);
  await page.getByLabel('Email').fill(ACCOUNTS[account].email);
  await page.getByLabel('Password').fill(ACCOUNTS[account].password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (account === 'superadmin') {
    await page.getByLabel('Authenticator code').fill(DEMO_MFA_CODE);
    await page.getByRole('button', { name: 'Verify' }).click();
  }
}

/** `makeAxeBuilder()` runs axe with the WCAG 2.1 A and AA rules (spec §10.2). */
export const test = base.extend<{ makeAxeBuilder: () => AxeBuilder }>({
  makeAxeBuilder: async ({ page }, provide) => {
    await provide(() =>
      new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']),
    );
  },
});

export { expect };
