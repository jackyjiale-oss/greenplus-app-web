import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { AppPage } from './app-page';

const renderPage = (appId = 'app-warehouse') =>
  render(<AppPage appId={appId} />, {
    auth: 'superadmin',
    route: `/console/catalogue/apps/${appId}`,
    path: '/console/catalogue/apps/:appId',
  });

const openEdit = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole('heading', { level: 1, name: 'Warehouse' });
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  return screen.findByRole('dialog', { name: 'Edit app' });
};

describe('app page', () => {
  it('shows the name, code, crumbs and details', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Warehouse' });
    expect(screen.getByText('warehouse')).toBeVisible();
    expect(screen.getByRole('link', { name: 'App catalogue' })).toHaveAttribute(
      'href',
      '/console/catalogue/apps',
    );
    expect(screen.getByText('1.4.2')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Modules' })).toBeVisible();
  });

  it("editing Warehouse's latest version saves with If-Match", async () => {
    const user = userEvent.setup();
    let ifMatch: string | null = null;
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT') ifMatch = request.headers.get('If-Match');
    });
    renderPage();
    const dialog = await openEdit(user);
    const latest = within(dialog).getByLabelText('Latest version');
    await user.clear(latest);
    await user.type(latest, '1.5.0');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    server.events.removeAllListeners();
    expect(ifMatch).toBe('"app-app-warehouse-1"');
    expect(await screen.findByText('1.5.0')).toBeVisible();
    expect(mockDb.catalogueApps.find((a) => a.id === 'app-warehouse')?.latestAppVersion).toBe(
      '1.5.0',
    );
  });

  it('switching an app off shows the subscriptions note', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openEdit(user);
    const note = 'An inactive app takes no new subscriptions. Existing ones keep working.';
    expect(within(dialog).queryByText(note)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('switch', { name: 'Active' }));
    expect(within(dialog).getByText(note)).toBeVisible();
  });

  it('a 412 keeps the form and Reload shows the new values', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openEdit(user);
    const app = mockDb.catalogueApps.find((a) => a.id === 'app-warehouse');
    if (!app) throw new Error('fixture missing');
    app.name = 'Changed elsewhere';
    app.version += 1;
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(
      await within(dialog).findByText(
        'This record changed since you opened it. Reload to see the latest version.',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Name')).toHaveValue('Changed elsewhere');
    });
  });

  it('hides Edit without catalog.manage', async () => {
    server.use(mePermissions(['cloudverify.company.view']));
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Warehouse' });
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('an unknown app shows the not-found state', async () => {
    renderPage('nope');
    expect(await screen.findByRole('heading', { level: 1, name: 'App not found' })).toBeVisible();
  });
});
