import { ACCOUNTS, DEMO_MFA_CODE, expect, signIn, test } from './fixtures';

test('staff signs in at /console/login and sees the console home', async ({ page }) => {
  await signIn(page, 'staff');

  await expect(page).toHaveURL(/\/console$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open user menu for Sam Staff' })).toBeVisible();
  await expect(page).toHaveTitle('Console · GreenPlus');
});

test('companyadmin signs in at /login, picks Beta Trading, and the switcher changes company', async ({
  page,
}) => {
  await signIn(page, 'companyadmin');

  await expect(page).toHaveURL(/\/select-company$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Choose a company' })).toBeVisible();
  await page.getByRole('link', { name: 'Beta Trading' }).click();

  await expect(page).toHaveURL(/\/c\/company-b$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Beta Trading' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Company' }).click();
  await page.getByRole('option', { name: 'Acme Sdn Bhd' }).click();

  await expect(page).toHaveURL(/\/c\/company-a$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Acme Sdn Bhd' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Company' })).toHaveText('Acme Sdn Bhd');
});

test('the switcher keeps the page: it moves the account page to the other company', async ({
  page,
}) => {
  await signIn(page, 'companyadmin', '/c/company-b');
  await expect(page.getByRole('heading', { level: 1, name: 'Beta Trading' })).toBeVisible();

  await page.getByRole('button', { name: 'Open user menu for Cara Companyadmin' }).click();
  await page.getByRole('menuitem', { name: 'Account' }).click();
  await expect(page).toHaveURL(/\/c\/company-b\/account$/);

  await page.getByRole('combobox', { name: 'Company' }).click();
  await page.getByRole('option', { name: 'Acme Sdn Bhd' }).click();

  await expect(page).toHaveURL(/\/c\/company-a\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
});

test('companyadmin is refused at /console/login with the console copy', async ({ page }) => {
  await signIn(page, 'companyadmin', '/console/login');

  await expect(page.getByRole('alert')).toHaveText("This account can't use the staff console.");
  await expect(page).toHaveURL(/\/console\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Staff sign-in' })).toBeVisible();
});

test('a user with no company is refused at /login with the company copy', async ({ page }) => {
  await signIn(page, 'user', '/login');

  await expect(page.getByRole('alert')).toHaveText("This account doesn't administer any company.");
  await expect(page).toHaveURL(/\/login$/);
});

test('superadmin signs in with MFA code 123456', async ({ page }) => {
  await page.goto('/console/login');
  await page.getByLabel('Email').fill(ACCOUNTS.superadmin.email);
  await page.getByLabel('Password').fill(ACCOUNTS.superadmin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Two-step verification' }),
  ).toBeVisible();
  await page.getByLabel('Authenticator code').fill(DEMO_MFA_CODE);
  await page.getByRole('button', { name: 'Verify' }).click();

  await expect(page).toHaveURL(/\/console$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();
});

test('setting up an authenticator app asks for step-up and succeeds after the password', async ({
  page,
}) => {
  await signIn(page, 'staff', '/console/account?tab=security');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Security', selected: true })).toBeVisible();
  await expect(page.getByText('No authenticator app is set up.')).toBeVisible();

  await page.getByRole('button', { name: 'Set up authenticator app' }).click();

  const stepUp = page.getByRole('dialog', { name: "Confirm it's you" });
  await expect(stepUp).toBeVisible();
  await stepUp.getByLabel('Your password').fill(ACCOUNTS.staff.password);
  await stepUp.getByRole('button', { name: 'Confirm' }).click();
  await expect(stepUp).toBeHidden();

  const setup = page.getByRole('dialog', { name: 'Set up an authenticator app' });
  await expect(
    setup.getByRole('img', { name: 'QR code for your authenticator app' }),
  ).toBeVisible();
  await expect(setup.getByText('JBSW Y3DP EHPK 3PXP')).toBeVisible();
  await setup.getByLabel('6-digit code').fill(DEMO_MFA_CODE);
  await setup.getByRole('button', { name: 'Verify and turn on' }).click();

  const recovery = page.getByRole('dialog', { name: 'Save your recovery codes' });
  await expect(recovery).toBeVisible();
  await recovery.getByRole('button', { name: "I've saved these codes" }).click();
  await expect(recovery).toBeHidden();

  await expect(page.getByText('Confirmed')).toBeVisible();
  await expect(page.getByText('No authenticator app is set up.')).toBeHidden();
});
