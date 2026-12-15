import { expect, signIn, test } from './fixtures';

test('navigates the console and titles every page', async ({ page }) => {
  await signIn(page, 'staff');
  await expect(page).toHaveTitle('Console · GreenPlus');

  await page.getByRole('button', { name: 'Open user menu for Sam Staff' }).click();
  await page.getByRole('menuitem', { name: 'Account' }).click();

  await expect(page).toHaveURL(/\/console\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  await expect(page).toHaveTitle('Account · GreenPlus');

  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Home' })
    .click();
  await expect(page).toHaveURL(/\/console$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();
});

test('keeps the account tab in the URL', async ({ page }) => {
  await signIn(page, 'staff', '/console/account');
  await page.getByRole('tab', { name: 'Sessions' }).click();

  await expect(page).toHaveURL(/\/console\/account\?tab=sessions$/);
  await expect(page.getByRole('heading', { name: 'Active sessions' })).toBeVisible();
});

test('shows the 404 page inside the console shell', async ({ page }) => {
  await signIn(page, 'staff', '/console/does-not-exist');

  await expect(
    page.getByRole('heading', { level: 1, name: "We couldn't find that page" }),
  ).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
});

test('shows the 404 page inside the company shell', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a/does-not-exist');

  await expect(
    page.getByRole('heading', { level: 1, name: "We couldn't find that page" }),
  ).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Company' })).toBeVisible();
});

test('shows the public 404 page outside both portals', async ({ page }) => {
  await page.goto('/does-not-exist');

  await expect(
    page.getByRole('heading', { level: 1, name: "We couldn't find that page" }),
  ).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
});

test('is keyboard navigable: the skip link comes first and moves focus to the content', async ({
  page,
}) => {
  await signIn(page, 'staff');
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();
  await page.keyboard.press('Tab');

  const skipLink = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible(); // visible when focused (focus:not-sr-only)
  await page.keyboard.press('Enter');

  await expect(page.locator('#main-content')).toBeFocused();
});

test('keeps the sidebar in view while a long page scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 300 });
  await signIn(page, 'staff', '/console/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  await expect(page.getByLabel('Display name')).toBeVisible();

  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

  await expect(page.locator('aside')).toBeInViewport();
  // Still at the top of the window (the scroll offset may leave half a pixel of rounding).
  const top = (await page.locator('aside').boundingBox())?.y ?? Number.NaN;
  expect(Math.abs(top)).toBeLessThan(1);
});
