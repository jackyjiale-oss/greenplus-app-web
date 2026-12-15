import { expect, signIn, test } from './fixtures';

test('switches to Malay and remembers it', async ({ page }) => {
  await signIn(page);

  await page.getByRole('button', { name: 'Change language' }).click();
  await page.getByRole('menuitemradio', { name: 'Bahasa Melayu' }).click();

  await expect(page.getByRole('navigation', { name: 'Navigasi utama' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Papan pemuka' })).toBeVisible();
});
