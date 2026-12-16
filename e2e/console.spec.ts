import { expect, signIn, test } from './fixtures';

/**
 * The staff console, as superadmin (every permission) and as staff (the API's Admin role). Each test opens its page
 * directly through the sign-in helper, because the mock API resets on every full page load; inside a test it moves
 * with the app's own links and tabs.
 */

test.describe('as superadmin', () => {
  test('create a company, then disable and enable it', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/companies');
    await expect(page.getByRole('heading', { level: 1, name: 'Companies' })).toBeVisible();

    await page.getByRole('button', { name: 'Create company' }).click();
    const create = page.getByRole('dialog', { name: 'Create company' });
    await create.getByLabel('Code').fill('newco');
    await create.getByLabel('Name').fill('New Co Sdn Bhd');
    await create.getByRole('button', { name: 'Create company' }).click();

    await expect(page).toHaveURL(/\/console\/companies\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'New Co Sdn Bhd' })).toBeVisible();

    await page.getByRole('button', { name: 'Disable' }).click();
    const disable = page.getByRole('dialog', { name: 'Disable company' });
    await disable.getByLabel('Reason').fill('Unpaid invoices');
    await disable.getByRole('button', { name: 'Disable company' }).click();
    await expect(page.getByText('Company disabled.')).toBeVisible();
    await expect(page.getByText('Unpaid invoices')).toBeVisible();

    await page.getByRole('button', { name: 'Enable' }).click();
    await expect(page.getByText('Company enabled.')).toBeVisible();
    await expect(page.getByText('Unpaid invoices')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Disable' })).toBeVisible();
  });

  test("set a company's connection string", async ({ page }) => {
    const secret = 'Sup3rSecretPassw0rd';
    await signIn(page, 'superadmin', '/console/companies/company-b?tab=server');
    await expect(page.getByRole('heading', { level: 1, name: 'Beta Trading' })).toBeVisible();
    await expect(page.getByText('No server login yet.')).toBeVisible();

    await page.getByRole('button', { name: 'Set connection string' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set connection string' });
    await dialog
      .getByLabel('Connection string')
      .fill(`Server=newhost.example;Database=x;User Id=sa;Password=${secret}`);
    await dialog.getByRole('button', { name: 'Save connection string' }).click();

    await expect(page.getByText('Connection string saved.')).toBeVisible();
    await expect(page.getByText('newhost.example')).toBeVisible();
    // The string is write-only: nothing on the page shows it.
    await expect(page.getByText(secret)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Replace connection string' })).toBeVisible();
  });

  test('subscribe a company to an app', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/companies/company-b?tab=apps');
    await expect(page.getByRole('heading', { level: 1, name: 'Beta Trading' })).toBeVisible();

    await page.getByRole('button', { name: 'Subscribe' }).click();
    const dialog = page.getByRole('dialog', { name: 'Subscribe to an app' });
    await dialog.getByRole('combobox', { name: 'App' }).click();
    await page.getByRole('option', { name: 'HR Mobile' }).click();
    await dialog.getByRole('combobox', { name: 'Database' }).click();
    await page.getByRole('option').first().click();
    await dialog.getByRole('checkbox', { name: 'Leave' }).check();
    // The start date is a date picker: open it and choose a day.
    await dialog.getByRole('button', { name: 'Start date' }).click();
    await page.getByRole('grid').getByText('15', { exact: true }).first().click();
    await dialog.getByRole('button', { name: 'Subscribe' }).click();

    await expect(page.getByText('Subscription added.')).toBeVisible();
    await expect(dialog).toBeHidden();
    const row = page.getByRole('row').filter({ hasText: 'HR Mobile' });
    await expect(row).toBeVisible();
    await expect(row.getByText('Leave')).toBeVisible();
  });

  test('add a company admin to a company from the console', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/companies/company-a');
    await expect(page.getByRole('heading', { level: 1, name: 'Acme Sdn Bhd' })).toBeVisible();

    await page.getByRole('link', { name: 'Members' }).first().click();
    await expect(page).toHaveURL(/\/console\/companies\/company-a\/members$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible();

    await page.getByRole('button', { name: 'Add member' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add member' });
    await dialog.getByRole('radio', { name: 'Company admin' }).click();
    await dialog.getByLabel('Email').fill('boss@acme.test');
    await dialog.getByLabel('Display name').fill('Big Boss');
    await dialog.getByRole('button', { name: 'Add member' }).click();

    await expect(page).toHaveURL(/\/console\/companies\/company-a\/members\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Big Boss' })).toBeVisible();
    await expect(page.getByText('boss@acme.test')).toBeVisible();
  });

  test('invite a user with a role, then lock and unlock them', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/users');
    await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible();

    await page.getByRole('button', { name: 'Create user' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create user' });
    await dialog.getByLabel('Email').fill('new.person@acme.test');
    await dialog.getByLabel('Display name').fill('New Person');
    await dialog.getByRole('checkbox', { name: 'Help desk' }).check();
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(page).toHaveURL(/\/console\/users\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'New Person' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Roles' }).getByText('Help desk')).toBeVisible();

    const status = page.locator('dt', { hasText: 'Status' }).locator('..');
    await page.getByRole('button', { name: 'Lock' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Lock' }).click();
    await expect(status.getByText('Suspended')).toBeVisible();

    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(status.getByText('Active')).toBeVisible();
  });

  test('create a role and grant it a permission', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/roles');
    await expect(page.getByRole('heading', { level: 1, name: 'Roles' })).toBeVisible();

    await page.getByRole('button', { name: 'Create role' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create role' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Auditors');
    await dialog.getByRole('textbox', { name: 'Description' }).fill('Reads the logs');
    await dialog.getByRole('button', { name: 'Create role' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Auditors' })).toBeVisible();
    const trails = page.getByRole('checkbox', { name: /audit\.trails\.view/ });
    await expect(trails).not.toBeChecked();
    await trails.check();
    await page.getByRole('button', { name: 'Save permissions' }).click();

    await expect(page.getByText('Permissions saved')).toBeVisible();
    await expect(trails).toBeChecked();
  });

  test('create a service client and see its secret once', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/service-clients');
    await expect(page.getByRole('heading', { level: 1, name: 'Service clients' })).toBeVisible();

    await page.getByRole('button', { name: 'Add service client' }).click();
    const form = page.getByRole('dialog', { name: 'Add service client' });
    await form.getByLabel('Client id').fill('billing-api');
    await form.getByLabel('Name').fill('Billing API');
    await form.getByRole('button', { name: 'Add service client' }).click();

    const reveal = page.getByRole('dialog', { name: 'Service client secret' });
    const secret = reveal.getByRole('textbox', { name: 'Secret for billing-api' });
    await expect(secret).not.toHaveValue('');
    const value = await secret.inputValue();
    expect(value.length).toBeGreaterThan(16);

    await reveal.getByRole('button', { name: 'Done' }).click();
    await expect(reveal).toBeHidden();
    await expect(page.getByRole('row').filter({ hasText: 'billing-api' })).toBeVisible();
    // It is never shown again.
    await expect(page.getByText(value)).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Secret for billing-api' })).toHaveCount(0);
  });

  test('filter the audit trail and open a change', async ({ page }) => {
    await signIn(page, 'superadmin', '/console/audit/trails');
    await expect(page.getByRole('heading', { level: 1, name: 'Audit trail' })).toBeVisible();
    await expect(page.getByText('25 total')).toBeVisible();

    await page.getByRole('textbox', { name: 'Entity type' }).fill('CompanyServer');
    await expect(page.getByText('1 total')).toBeVisible();
    await expect(page).toHaveURL(/entityType=CompanyServer/);

    await page.getByRole('button', { name: 'Show changes' }).click();
    // A masked value shows as Hidden and never as its stored text.
    await expect(page.getByText('Hidden').first()).toBeVisible();
    await expect(page.getByText('****')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Hide changes' })).toBeVisible();
  });
});

test.describe('as staff', () => {
  test('staff sees Users, Roles, Sign-in log and Deliveries only', async ({ page }) => {
    await signIn(page, 'staff');
    await expect(page.getByRole('heading', { level: 1, name: 'Console' })).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    for (const name of ['Users', 'Roles', 'Sign-in log', 'Deliveries']) {
      await expect(nav.getByRole('link', { name })).toBeVisible();
    }
    for (const name of ['Companies', 'App catalogue', 'Service clients', 'Audit trail', 'Files']) {
      await expect(nav.getByRole('link', { name })).toHaveCount(0);
    }
  });
});
