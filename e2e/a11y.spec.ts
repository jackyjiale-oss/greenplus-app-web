import type { Locator } from '@playwright/test';

import { type AccountName, expect, signIn, test } from './fixtures';

/**
 * Waits until a dialog is open and has finished animating, so axe never reads a colour from the middle
 * of the fade-in (which has failed color-contrast on a half-transparent text).
 */
async function dialogSettled(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-state', 'open');
  await dialog.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)),
    );
  });
}

test('the login page has no WCAG A/AA violations, in light and dark', async ({
  page,
  makeAxeBuilder,
}) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect((await makeAxeBuilder().analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  // Choosing an item closes the menu. Scan the page, not the page behind a closing menu.
  await expect(page.getByRole('menu')).toBeHidden();
  expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
});

for (const path of ['/console/login', '/forgot-password', '/does-not-exist']) {
  test(`${path} has no WCAG A/AA violations`, async ({ page, makeAxeBuilder }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
  });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Signed-in pages: each is opened directly, so its guard sends the visitor to sign in and back. */
const SIGNED_IN_PAGES: { path: string; account: AccountName; heading: string }[] = [
  { path: '/console', account: 'staff', heading: 'Console' },
  { path: '/console/account', account: 'staff', heading: 'Account' },
  { path: '/select-company', account: 'companyadmin', heading: 'Choose a company' },
  { path: '/c/company-a', account: 'companyadmin', heading: 'Acme Sdn Bhd' },
  { path: '/c/company-a/members', account: 'companyadmin', heading: 'Members' },
  {
    path: '/c/company-a/members/member-a-superadmin',
    account: 'companyadmin',
    heading: 'Sara Superadmin',
  },
  { path: '/c/company-a/devices', account: 'companyadmin', heading: 'Devices' },
  { path: '/c/company-a/apps', account: 'companyadmin', heading: 'Apps' },
  // The staff console, as superadmin (every permission).
  { path: '/console/companies', account: 'superadmin', heading: 'Companies' },
  { path: '/console/companies/company-a', account: 'superadmin', heading: 'Acme Sdn Bhd' },
  {
    path: '/console/companies/company-a?tab=server',
    account: 'superadmin',
    heading: 'Acme Sdn Bhd',
  },
  {
    path: '/console/companies/company-a?tab=databases',
    account: 'superadmin',
    heading: 'Acme Sdn Bhd',
  },
  { path: '/console/companies/company-a?tab=apps', account: 'superadmin', heading: 'Acme Sdn Bhd' },
  { path: '/console/companies/company-a/members', account: 'superadmin', heading: 'Members' },
  { path: '/console/catalogue/apps', account: 'superadmin', heading: 'App catalogue' },
  {
    path: '/console/catalogue/apps/app-warehouse?tab=routes',
    account: 'superadmin',
    heading: 'Warehouse',
  },
  { path: '/console/service-clients', account: 'superadmin', heading: 'Service clients' },
  { path: '/console/users', account: 'superadmin', heading: 'Users' },
  { path: '/console/users/user-acme-01', account: 'superadmin', heading: 'User 01' },
  { path: '/console/roles', account: 'superadmin', heading: 'Roles' },
  { path: '/console/roles/role-helpdesk', account: 'superadmin', heading: 'Help desk' },
  { path: '/console/audit/trails', account: 'superadmin', heading: 'Audit trail' },
  { path: '/console/audit/sign-ins', account: 'superadmin', heading: 'Sign-in log' },
  { path: '/console/deliveries', account: 'superadmin', heading: 'Deliveries' },
  { path: '/console/files', account: 'superadmin', heading: 'Files' },
];

for (const { path, account, heading } of SIGNED_IN_PAGES) {
  test(`${path} has no WCAG A/AA violations`, async ({ page, makeAxeBuilder }) => {
    await signIn(page, account, path);
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(path)}$`));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    // Wait for the page's data: no skeleton left to scan.
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

    expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
  });
}

test('the member page tabs and the company dialogs have no violations', async ({
  page,
  makeAxeBuilder,
}) => {
  await signIn(page, 'companyadmin', '/c/company-a/members/member-a-user04');
  await expect(page.getByRole('heading', { level: 1, name: 'User 04' })).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  expect((await makeAxeBuilder().analyze()).violations, 'Apps tab').toEqual([]);

  await page.getByRole('tab', { name: 'Devices' }).click();
  await expect(page.getByRole('tab', { name: 'Devices', selected: true })).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  expect((await makeAxeBuilder().analyze()).violations, 'Devices tab').toEqual([]);

  await page.getByRole('tab', { name: 'Apps' }).click();
  await page
    .getByRole('listitem')
    .filter({ hasText: 'HR Mobile' })
    .getByRole('button', { name: 'Grant' })
    .click();
  await dialogSettled(page.getByRole('dialog', { name: 'Grant HR Mobile access' }));
  expect((await makeAxeBuilder().analyze()).violations, 'Grant dialog').toEqual([]);
});

test('the add member dialog has no violations', async ({ page, makeAxeBuilder }) => {
  await signIn(page, 'companyadmin', '/c/company-a/members');
  await page.getByRole('button', { name: 'Add member' }).click();
  await dialogSettled(page.getByRole('dialog', { name: 'Add member' }));
  expect((await makeAxeBuilder().analyze()).violations, 'Add member').toEqual([]);
});

test('the reject device dialog has no violations', async ({ page, makeAxeBuilder }) => {
  await signIn(page, 'companyadmin', '/c/company-a/devices');
  await page.getByRole('button', { name: "Reject User 01's Pixel 8 of User 01" }).click();
  await dialogSettled(page.getByRole('dialog', { name: 'Reject this device?' }));
  expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
});

test('every account tab has no violations', async ({ page, makeAxeBuilder }) => {
  await signIn(page, 'superadmin', '/console/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();

  for (const [tab, ready] of [
    ['Password', 'Current password'],
    ['Security', 'Regenerate recovery codes'],
    ['Sessions', 'Sign out everywhere'],
    ['Devices', 'Trusted devices'],
  ] as const) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByText(ready, { exact: true }).first()).toBeVisible();
    // Wait for the tab's data: no skeleton left to scan.
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    expect((await makeAxeBuilder().analyze()).violations, tab).toEqual([]);
  }
});

test('the console has no violations in Malay and in dark mode', async ({
  page,
  makeAxeBuilder,
}) => {
  await signIn(page, 'staff');
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();

  await page.getByRole('button', { name: 'Change language' }).click();
  await page.getByRole('menuitemradio', { name: 'Bahasa Melayu' }).click();
  await page.getByRole('button', { name: 'Tukar tema' }).click();
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Konsol' })).toBeVisible();

  expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
});

// While a Radix menu or select is open, Radix hides the rest of the page with aria-hidden and its focus
// trap keeps focus inside. axe still reports the hidden controls as focusable (`aria-hidden-focus`), so that
// one rule is switched off for these states. Every other rule still applies. Dialogs are scanned with every rule.
const RADIX_HIDDEN_FOCUS = ['aria-hidden-focus'];

test('open menus and the company switcher have no violations', async ({ page, makeAxeBuilder }) => {
  await signIn(page, 'companyadmin', '/c/company-a');
  await expect(page.getByRole('heading', { level: 1, name: 'Acme Sdn Bhd' })).toBeVisible();

  await page.getByRole('button', { name: 'Open user menu for Cara Companyadmin' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  expect((await makeAxeBuilder().disableRules(RADIX_HIDDEN_FOCUS).analyze()).violations).toEqual(
    [],
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();

  await page.getByRole('combobox', { name: 'Company' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  expect((await makeAxeBuilder().disableRules(RADIX_HIDDEN_FOCUS).analyze()).violations).toEqual(
    [],
  );
});

test('the step-up and authenticator setup dialogs have no violations', async ({
  page,
  makeAxeBuilder,
}) => {
  await signIn(page, 'staff', '/console/account?tab=security');
  await page.getByRole('button', { name: 'Set up authenticator app' }).click();

  const stepUp = page.getByRole('dialog', { name: "Confirm it's you" });
  await dialogSettled(stepUp);
  expect((await makeAxeBuilder().analyze()).violations).toEqual([]);

  await stepUp.getByLabel('Your password').fill('demo1234');
  await stepUp.getByRole('button', { name: 'Confirm' }).click();
  const setup = page.getByRole('dialog', { name: 'Set up an authenticator app' });
  await expect(
    setup.getByRole('img', { name: 'QR code for your authenticator app' }),
  ).toBeVisible();
  await dialogSettled(setup);
  expect((await makeAxeBuilder().analyze()).violations).toEqual([]);
});
