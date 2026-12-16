import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen, waitFor, within } from '@/test/render';

import { AppsPage } from './apps-page';

const renderPage = () =>
  render(<AppsPage />, {
    auth: 'superadmin',
    route: '/console/catalogue/apps',
    routes: [{ path: '/console/catalogue/apps/:appId', element: <p>App page</p> }],
  });

describe('apps page', () => {
  it('lists Warehouse, HR Mobile and Sales Order in order, Sales Order inactive', async () => {
    renderPage();
    const table = await screen.findByRole('table');
    await within(table).findByText('Warehouse');
    const [first, second, third, ...rest] = within(table).getAllByRole('row').slice(1);
    if (!first || !second || !third) throw new Error('rows missing');
    expect(rest).toHaveLength(0);
    expect(within(first).getByRole('link', { name: 'Warehouse' })).toHaveAttribute(
      'href',
      '/console/catalogue/apps/app-warehouse',
    );
    expect(within(first).getByText('warehouse')).toBeVisible();
    expect(within(first).getByText('Active')).toBeVisible();
    expect(within(first).getByText('1.4.2')).toBeVisible();
    expect(within(second).getByRole('link', { name: 'HR Mobile' })).toBeVisible();
    expect(within(third).getByRole('link', { name: 'Sales Order' })).toBeVisible();
    expect(within(third).getByText('Inactive')).toBeVisible();
  });

  it('adding app code portal shows the reserved message on the code field', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Add app' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add app' });
    expect(within(dialog).getByText("Used in the gateway's address; never changed")).toBeVisible();
    await user.type(within(dialog).getByLabelText('Code'), 'portal');
    await user.type(within(dialog).getByLabelText('Name'), 'Portal');
    await user.click(within(dialog).getByRole('button', { name: 'Add app' }));

    const code = within(dialog).getByLabelText('Code');
    await waitFor(() => {
      expect(code).toHaveAccessibleDescription(/reserved/i);
    });
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Portal');
  });

  it('a new app is listed and opens its page', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Add app' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add app' });
    await user.type(within(dialog).getByLabelText('Code'), 'fleet');
    await user.type(within(dialog).getByLabelText('Name'), 'Fleet');
    await user.click(within(dialog).getByRole('button', { name: 'Add app' }));
    expect(await screen.findByText('App page')).toBeVisible();
  });
});
