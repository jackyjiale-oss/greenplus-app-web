import { ACCOUNTS, expect, signIn, test } from './fixtures';

test('sends a visitor to the console login and back to the page they asked for', async ({
  page,
}) => {
  await page.goto('/console/account');
  await expect(page).toHaveURL(/\/console\/login\?returnTo=%2Fconsole%2Faccount$/);

  await page.getByLabel('Email').fill(ACCOUNTS.staff.email);
  await page.getByLabel('Password').fill(ACCOUNTS.staff.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/console\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
});

test('sends a visitor to a company page to the company login, not the console one', async ({
  page,
}) => {
  await page.goto('/c/company-a');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fc%2Fcompany-a$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
});

test('explains wrong credentials', async ({ page }) => {
  await page.goto('/console/login');
  await page.getByLabel('Email').fill(ACCOUNTS.staff.email);
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');
  // A failed attempt never leaves the password in the field.
  await expect(page.getByLabel('Password')).toHaveValue('');
});

test("signs out from the user menu to the portal's own login page", async ({ page }) => {
  await signIn(page, 'staff');
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();

  await page.getByRole('button', { name: 'Open user menu for Sam Staff' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();

  await expect(page).toHaveURL(/\/console\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Staff sign-in' })).toBeVisible();
});

test('a new tab must sign in again: the session belongs to the tab that signed in', async ({
  page,
  context,
}) => {
  await signIn(page, 'staff');
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();

  const other = await context.newPage();
  await other.goto('/console');
  await expect(other).toHaveURL(/\/console\/login\?returnTo=%2Fconsole$/);
  await expect(other.getByRole('heading', { level: 1, name: 'Staff sign-in' })).toBeVisible();
});
