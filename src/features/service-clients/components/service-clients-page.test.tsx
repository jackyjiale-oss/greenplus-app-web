import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { render, screen, waitFor, within } from '@/test/render';

import { ServiceClientsPage } from './service-clients-page';

const renderPage = () =>
  render(<ServiceClientsPage />, { auth: 'superadmin', route: '/console/service-clients' });

async function rowOf(clientId: string) {
  const table = await screen.findByRole('table');
  const cell = await within(table).findByText(clientId);
  const row = cell.closest('tr');
  if (!row) throw new Error('row missing');
  return row;
}

/** Everything the app keeps in memory that could hold the secret. */
const cachesOf = (client: ReturnType<typeof renderPage>['queryClient']) =>
  JSON.stringify([
    ...client
      .getQueryCache()
      .getAll()
      .map((q) => [q.queryKey, q.state.data]),
    ...client
      .getMutationCache()
      .getAll()
      .map((m) => [m.state.variables, m.state.data]),
  ]);

describe('service clients page', () => {
  it('lists both clients with their status', async () => {
    renderPage();
    const erp = await rowOf('erp-backend');
    expect(within(erp).getByText('ERP backend')).toBeVisible();
    expect(within(erp).getByText('Active')).toBeVisible();
    expect(within(erp).getByRole('button', { name: 'Disable' })).toBeVisible();
    const worker = await rowOf('report-worker');
    expect(within(worker).getByText('Report worker')).toBeVisible();
    expect(within(worker).getByText('Disabled')).toBeVisible();
    expect(within(worker).getByRole('button', { name: 'Enable' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Service clients' })).toBeVisible();
  });

  it('creating a client shows its secret once', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Add service client' }));
    const form = await screen.findByRole('dialog', { name: 'Add service client' });
    await user.type(within(form).getByLabelText('Client id'), 'billing-api');
    await user.type(within(form).getByLabelText('Name'), 'Billing API');
    await user.click(within(form).getByRole('button', { name: 'Add service client' }));

    const secretDialog = await screen.findByRole('dialog', { name: 'Service client secret' });
    const secret = within(secretDialog).getByRole('textbox', {
      name: 'Secret for billing-api',
    });
    expect((secret as HTMLTextAreaElement).value.length).toBeGreaterThan(16);
    expect(
      within(secretDialog).getByText("Copy it now. It won't be shown again.", {
        exact: false,
      }),
    ).toBeVisible();
  });

  it('the secret is gone after closing and is not in the query cache', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Add service client' }));
    const form = await screen.findByRole('dialog', { name: 'Add service client' });
    await user.type(within(form).getByLabelText('Client id'), 'billing-api');
    await user.type(within(form).getByLabelText('Name'), 'Billing API');
    await user.click(within(form).getByRole('button', { name: 'Add service client' }));

    const secretDialog = await screen.findByRole('dialog', { name: 'Service client secret' });
    const secret = within(secretDialog).getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Secret for billing-api',
    }).value;
    // While it is open, it lives only in the mutation's result.
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data),
      ),
    ).not.toContain(secret);

    // Escape does not close it; only Done does.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Service client secret' })).toBeVisible();

    await user.click(within(secretDialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(document.body.innerHTML).not.toContain(secret);
    expect(cachesOf(queryClient)).not.toContain(secret);
    expect(JSON.stringify(mockDb)).not.toContain(secret);
    expect(await rowOf('billing-api')).toBeVisible();
  });

  it('rotating asks first and shows the new secret', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderPage();
    const erp = await rowOf('erp-backend');
    await user.click(within(erp).getByRole('button', { name: 'Rotate secret' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('The old secret stops working at once.')).toBeVisible();
    // Nothing was rotated yet.
    expect(screen.queryByRole('dialog', { name: 'Service client secret' })).not.toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Rotate secret' }));

    const secretDialog = await screen.findByRole('dialog', { name: 'Service client secret' });
    const secret = within(secretDialog).getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Secret for erp-backend',
    }).value;
    expect(secret.length).toBeGreaterThan(16);
    await user.click(within(secretDialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(document.body.innerHTML).not.toContain(secret);
    expect(cachesOf(queryClient)).not.toContain(secret);
  });

  it('declining the rotate confirmation changes nothing', async () => {
    const user = userEvent.setup();
    renderPage();
    const erp = await rowOf('erp-backend');
    await user.click(within(erp).getByRole('button', { name: 'Rotate secret' }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disabling asks first and shows Disabled', async () => {
    const user = userEvent.setup();
    renderPage();
    const erp = await rowOf('erp-backend');
    await user.click(within(erp).getByRole('button', { name: 'Disable' }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Disable' }));
    await waitFor(async () => {
      expect(within(await rowOf('erp-backend')).getByText('Disabled')).toBeVisible();
    });
  });

  it('enabling runs straight away', async () => {
    const user = userEvent.setup();
    renderPage();
    const worker = await rowOf('report-worker');
    await user.click(within(worker).getByRole('button', { name: 'Enable' }));
    await waitFor(async () => {
      expect(within(await rowOf('report-worker')).getByText('Active')).toBeVisible();
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('shows the 409 on the client id field and keeps the dialog', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Add service client' }));
    const form = await screen.findByRole('dialog', { name: 'Add service client' });
    await user.type(within(form).getByLabelText('Client id'), 'report-worker');
    await user.type(within(form).getByLabelText('Name'), 'Dup');
    await user.click(within(form).getByRole('button', { name: 'Add service client' }));
    const field = within(form).getByLabelText('Client id');
    await waitFor(() => {
      expect(field).toHaveAccessibleDescription(/already/i);
    });
    expect(screen.queryByRole('dialog', { name: 'Service client secret' })).not.toBeInTheDocument();
  });
});
