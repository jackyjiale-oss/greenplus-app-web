import { expect, signIn, test } from './fixtures';

test('switches to dark mode, persists it, and applies it before the app loads', async ({
  page,
}) => {
  await page.goto('/console/login');
  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page.reload({ waitUntil: 'domcontentloaded' });
  // The inline bootstrap script ran during parsing, before React: no light flash.
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);
});

test('the console header switches the theme, and the login page keeps it after sign-out', async ({
  page,
}) => {
  await signIn(page, 'staff');
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();

  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: 'Open user menu for Sam Staff' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/console\/login$/);
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
});
