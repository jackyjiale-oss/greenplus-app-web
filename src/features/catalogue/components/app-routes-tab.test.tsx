import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { AppPage } from './app-page';

const renderTab = () =>
  render(<AppPage appId="app-warehouse" />, {
    auth: 'superadmin',
    route: '/console/catalogue/apps/app-warehouse?tab=routes',
    path: '/console/catalogue/apps/:appId',
  });

interface Put {
  ifMatch: string | null;
  body: { routes: Record<string, unknown>[] };
}

/** Records every PUT to the routes so a test can see what was sent, and whether anything was. */
const recordPuts = () => {
  const puts: Put[] = [];
  server.events.on('request:start', ({ request }) => {
    if (request.method === 'PUT' && request.url.endsWith('/routes')) {
      void request
        .clone()
        .json()
        .then((body: Put['body']) => {
          puts.push({ ifMatch: request.headers.get('If-Match'), body });
        });
    }
  });
  return puts;
};

/** A wait for steps that load a lazy chunk or open a Select, which a loaded machine can slow. */
const SLOW = 10_000;

const prefixOf = (n: number) => screen.getByLabelText(`Route ${String(n)} path prefix`);

const addRoute = async (
  user: ReturnType<typeof userEvent.setup>,
  prefix: string,
  rowNumber: number,
) => {
  await user.click(screen.getByRole('button', { name: 'Add route' }));
  await user.type(
    await screen.findByLabelText(`Route ${String(rowNumber)} path prefix`, undefined, {
      timeout: SLOW,
    }),
    prefix,
  );
};

afterEach(() => {
  server.events.removeAllListeners();
});

describe('app routes tab', () => {
  it("shows Warehouse's three routes with their modules and limits", async () => {
    renderTab();
    expect(await screen.findByLabelText('Route 1 path prefix')).toHaveValue('receiving');
    expect(prefixOf(2)).toHaveValue('picking');
    expect(prefixOf(3)).toHaveValue('stock');
    expect(screen.getByLabelText('Route 1 timeout (seconds)')).toHaveValue('30');
    expect(screen.getByLabelText('Route 1 max body (KB)')).toHaveValue('512');
    expect(screen.getByLabelText('Route 2 timeout (seconds)')).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Route 1 module' })).toHaveTextContent('Receiving');
    expect(screen.getByRole('combobox', { name: 'Route 3 module' })).toHaveTextContent(
      'Any module',
    );
    expect(screen.getByRole('switch', { name: 'Route 3 active' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save routes' })).toBeDisabled();
    expect(screen.getByText(/goes to the route with the longest matching prefix/)).toBeVisible();
  });

  it('adding a route stock-count to Stocktake saves the whole table with If-Match', async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    renderTab();
    // The lazy tab chunk and the Select's options can be slow under load: wait longer than the default.
    await screen.findByLabelText('Route 1 path prefix', undefined, { timeout: SLOW });
    await addRoute(user, 'stock-count', 4);
    await user.click(await screen.findByRole('combobox', { name: 'Route 4 module' }));
    await user.click(
      await screen.findByRole('option', { name: 'Stocktake (Inactive)' }, { timeout: SLOW }),
    );
    await user.type(await screen.findByLabelText('Route 4 timeout (seconds)'), '45');
    await user.click(screen.getByRole('button', { name: 'Save routes' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.ifMatch).toBe('"routes-app-warehouse-1"');
    const sent = puts[0]?.body.routes ?? [];
    expect(sent.map((r) => r.pathPrefix)).toEqual(['receiving', 'picking', 'stock', 'stock-count']);
    expect(sent[3]).toMatchObject({
      moduleId: 'mod-wh-stocktake',
      timeoutSeconds: 45,
      maxBodyKb: null,
      isActive: true,
    });
    expect(sent[1]).toMatchObject({ timeoutSeconds: null, maxBodyKb: null });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save routes' })).toBeDisabled();
    });
    expect(mockDb.appRoutes['app-warehouse']?.routes).toHaveLength(4);
    expect(await screen.findByLabelText('Route 4 path prefix')).toHaveValue('stock-count');
  });

  it('a prefix listed twice keeps the rows and shows the message', async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    renderTab();
    await screen.findByLabelText('Route 1 path prefix');

    // Listed exactly twice: the client stops it before anything is sent.
    await addRoute(user, 'picking', 4);
    await user.click(screen.getByRole('button', { name: 'Save routes' }));
    expect(await screen.findAllByText('Listed twice')).toHaveLength(2);
    expect(puts).toHaveLength(0);

    // Differing only in case: the client lets it through and the API refuses it.
    const fourth = prefixOf(4);
    await user.clear(fourth);
    await user.type(fourth, 'Picking');
    await user.click(screen.getByRole('button', { name: 'Save routes' }));
    expect(await screen.findByText(/listed more than once/)).toBeVisible();
    // The recorder reads the body asynchronously, so the PUT may be noted a moment later.
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(prefixOf(1)).toHaveValue('receiving');
    expect(prefixOf(4)).toHaveValue('Picking');
    // Both rows of the pair are marked, whichever spelling the API names.
    expect(screen.getAllByText('Listed twice')).toHaveLength(2);
    expect(mockDb.appRoutes['app-warehouse']?.routes).toHaveLength(3);
  });

  it('removing a route asks before saving', async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    renderTab();
    await screen.findByLabelText('Route 1 path prefix');
    await user.click(screen.getByRole('button', { name: 'Remove route 3' }));
    expect(screen.queryByLabelText('Route 3 path prefix')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save routes' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText(
        '1 route will be removed. Requests to it will no longer reach the backend.',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(puts).toHaveLength(0);
    expect(prefixOf(2)).toHaveValue('picking');

    await user.click(screen.getByRole('button', { name: 'Save routes' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.body.routes.map((r) => r.pathPrefix)).toEqual(['receiving', 'picking']);
    await waitFor(() => {
      expect(mockDb.appRoutes['app-warehouse']?.routes).toHaveLength(2);
    });
  });

  it('a change someone else made shows the stale notice', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByLabelText('Route 1 path prefix');
    await addRoute(user, 'extra', 4);
    const stored = mockDb.appRoutes['app-warehouse'];
    if (stored) stored.version += 1;
    await user.click(screen.getByRole('button', { name: 'Save routes' }));
    expect(await screen.findByText(/changed since you opened it/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(screen.queryByLabelText('Route 4 path prefix')).not.toBeInTheDocument();
    });
  });

  it('without catalog.manage the routes are read-only', async () => {
    server.use(mePermissions(['cloudverify.company.view']));
    renderTab();
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('receiving')).toBeVisible();
    expect(within(table).getByText('Receiving')).toBeVisible();
    expect(within(table).getByText('30 s')).toBeVisible();
    expect(within(table).getByText('512 KB')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add route' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save routes' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Route 1 path prefix')).not.toBeInTheDocument();
  });
});
