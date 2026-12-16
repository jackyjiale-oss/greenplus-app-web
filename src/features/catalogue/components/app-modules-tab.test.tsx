import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { render, screen, waitFor, within } from '@/test/render';

import { AppPage } from './app-page';

const renderTab = () =>
  render(<AppPage appId="app-warehouse" />, {
    auth: 'superadmin',
    route: '/console/catalogue/apps/app-warehouse?tab=modules',
    path: '/console/catalogue/apps/:appId',
  });

describe('app modules tab', () => {
  it('lists the modules with their stored codes and status', async () => {
    renderTab();
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('warehouse.receiving')).toBeVisible();
    const row = within(table).getByText('warehouse.stocktake').closest('tr');
    if (!row) throw new Error('row missing');
    expect(within(row).getByText('Inactive')).toBeVisible();
  });

  it('adding module stock to Warehouse lists warehouse.stock', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: 'Add module' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add module' });
    await user.type(within(dialog).getByLabelText('Code'), 'stock');
    expect(within(dialog).getByText('Stored as warehouse.stock')).toBeVisible();
    await user.type(within(dialog).getByLabelText('Name'), 'Stock');
    await user.click(within(dialog).getByRole('button', { name: 'Add module' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('warehouse.stock')).toBeVisible();
  });

  it('a taken module code stays in the dialog with the message', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: 'Add module' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add module' });
    await user.type(within(dialog).getByLabelText('Code'), 'picking');
    await user.type(within(dialog).getByLabelText('Name'), 'Picking again');
    await user.click(within(dialog).getByRole('button', { name: 'Add module' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/already in use/);
  });

  it('edits a module with its ETag: name and active', async () => {
    const user = userEvent.setup();
    renderTab();
    const row = (await screen.findByText('warehouse.receiving')).closest('tr');
    if (!row) throw new Error('row missing');
    await user.click(within(row).getByRole('button', { name: 'Edit Receiving' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit module' });
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Name')).toHaveValue('Receiving');
    });
    const name = within(dialog).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Goods in');
    await user.click(within(dialog).getByRole('switch', { name: 'Active' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Goods in')).toBeVisible();
    const stored = mockDb.catalogueApps
      .find((a) => a.id === 'app-warehouse')
      ?.modules.find((m) => m.id === 'mod-wh-receiving');
    expect(stored?.isActive).toBe(false);
  });
});
