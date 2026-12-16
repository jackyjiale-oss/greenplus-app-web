import { expect, signIn, test } from './fixtures';

/**
 * The company admin portal, as companyadmin on Acme Sdn Bhd (company-a). Each test opens its page directly through
 * the sign-in helper, because the mock API resets on every full page load.
 */

test('approve a pending device from the queue', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a/devices');
  await expect(page.getByRole('heading', { level: 1, name: 'Devices' })).toBeVisible();

  const approve = page.getByRole('button', { name: "Approve User 01's Pixel 8 of User 01" });
  await expect(approve).toBeVisible();
  await approve.click();

  await expect(page.getByText('Device approved.')).toBeVisible();
  // It has left the Pending queue.
  await expect(approve).toBeHidden();
});

test('reject a device with a reason', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a/devices');
  await page.getByRole('button', { name: "Reject User 01's Pixel 8 of User 01" }).click();

  const dialog = page.getByRole('dialog', { name: 'Reject this device?' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Reason').fill('Not a company device');
  await dialog.getByRole('button', { name: 'Reject' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Device rejected.')).toBeVisible();
  await expect(
    page.getByRole('button', { name: "Reject User 01's Pixel 8 of User 01" }),
  ).toBeHidden();
});

test('add an app user and land on their page', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a/members');
  await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible();

  await page.getByRole('button', { name: 'Add member' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add member' });
  await dialog.getByLabel('Email').fill('new.hire@example.com');
  await dialog.getByLabel('Display name').fill('New Hire');
  await dialog.getByLabel('Employee code (optional)').fill('E-900');
  await dialog.getByRole('button', { name: 'Add member' }).click();

  await expect(page).toHaveURL(/\/c\/company-a\/members\/[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'New Hire' })).toBeVisible();
  await expect(page.getByText('new.hire@example.com')).toBeVisible();
});

test('grant HR Mobile to a member and remove it again', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a/members/member-a-user04');
  await expect(page.getByRole('heading', { level: 1, name: 'User 04' })).toBeVisible();

  const hr = page.getByRole('listitem').filter({ hasText: 'HR Mobile' });
  await expect(hr.getByText('Not granted')).toBeVisible();
  await hr.getByRole('button', { name: 'Grant' }).click();

  const dialog = page.getByRole('dialog', { name: 'Grant HR Mobile access' });
  await dialog.getByLabel('Leave').check();
  await dialog.getByRole('button', { name: 'Grant' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Access to HR Mobile saved.')).toBeVisible();
  await expect(hr.getByText('Granted', { exact: true })).toBeVisible();

  await hr.getByRole('button', { name: 'Remove access' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Remove access' }).click();

  await expect(page.getByText('Access to HR Mobile removed.')).toBeVisible();
  await expect(hr.getByText('Not granted')).toBeVisible();
});

test('disable and re-enable a member', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a/members/member-a-user04');
  await expect(page.getByRole('heading', { level: 1, name: 'User 04' })).toBeVisible();

  await page.getByRole('button', { name: 'Disable' }).click();
  const dialog = page.getByRole('dialog', { name: 'Disable member' });
  await dialog.getByLabel('Reason').fill('Left the company');
  await dialog.getByRole('button', { name: 'Disable' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Member disabled.')).toBeVisible();
  await expect(page.getByText('Left the company')).toBeVisible();

  await page.getByRole('button', { name: 'Enable' }).click();
  await expect(page.getByText('Member enabled.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Disable' })).toBeVisible();
  await expect(page.getByText('Left the company')).toBeHidden();
});

test('the overview counts link to their pages', async ({ page }) => {
  await signIn(page, 'companyadmin', '/c/company-a');
  const main = page.getByRole('main');
  // The whole card name, anchored: a substring check would let a count of 24 pass for 4.
  await expect(main.getByRole('link', { name: /^Members\s*26$/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /^Pending devices\s*4$/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /^Apps\s*2$/ })).toBeVisible();

  await main.getByRole('link', { name: /Pending devices/ }).click();
  await expect(page).toHaveURL(/\/c\/company-a\/devices$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Devices' })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Overview' })
    .click();
  await main.getByRole('link', { name: /Members/ }).click();
  await expect(page).toHaveURL(/\/c\/company-a\/members$/);

  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Overview' })
    .click();
  await main.getByRole('link', { name: /^Apps/ }).first().click();
  await expect(page).toHaveURL(/\/c\/company-a\/apps$/);
});
