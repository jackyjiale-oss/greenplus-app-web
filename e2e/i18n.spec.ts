import { expect, signIn, test } from './fixtures';

test('switches between English, Malay and Simplified Chinese, and remembers the choice', async ({
  page,
}) => {
  await signIn(page, 'staff');
  await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();

  await page.getByRole('button', { name: 'Change language' }).click();
  await page.getByRole('menuitemradio', { name: 'Bahasa Melayu' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await expect(page.getByRole('heading', { level: 1, name: 'Konsol' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigasi utama' })).toBeVisible();
  await expect(page).toHaveTitle('Konsol · GreenPlus');

  await page.getByRole('button', { name: 'Tukar bahasa' }).click();
  await page.getByRole('menuitemradio', { name: '简体中文' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  await expect(page.getByRole('heading', { level: 1, name: '控制台' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible();

  // A reload signs out (the mock API forgets its sessions), but the language stays.
  await page.reload();
  await expect(page).toHaveURL(/\/console\/login/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  await expect(page.getByRole('heading', { level: 1, name: '员工登录' })).toBeVisible();

  await page.getByRole('button', { name: '切换语言' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'Staff sign-in' })).toBeVisible();
});
