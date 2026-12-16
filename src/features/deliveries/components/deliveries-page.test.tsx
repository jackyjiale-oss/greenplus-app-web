import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { DeliveriesPage } from './deliveries-page';

const renderPage = (search = '') =>
  render(<DeliveriesPage />, {
    auth: 'superadmin',
    route: `/console/deliveries${search}`,
    path: '/console/deliveries',
    routes: [{ path: '/console/users/:userId', element: <p>User page</p> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('deliveries page', () => {
  it('lists 10 deliveries newest first with masked emails', async () => {
    renderPage();
    await screen.findByText('25 total');
    expect(dataRows()).toHaveLength(10);
    expect(dataRows()[0]).toHaveTextContent('auth.email_confirmation');
    expect(dataRows()[0]).toHaveTextContent('Dead-lettered');
    expect(dataRows()[0]).toHaveTextContent('a****@example.com');
    expect(dataRows()[1]).toHaveTextContent('In-app');
    expect(screen.getAllByText('a****@example.com').length).toBeGreaterThan(1);
    expect(within(dataRows()[0]!).getByTitle(/SMTP 550/)).toBeVisible();
  });

  it('the Dead-lettered filter shows two', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('25 total');
    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(await screen.findByRole('option', { name: 'Dead-lettered' }));
    await screen.findByText('2 total');
    expect(dataRows()).toHaveLength(2);
    expect(router.state.location.search).toContain('status=DeadLettered');
  });

  it('filters by channel and by type code in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('25 total');
    await user.click(screen.getByRole('combobox', { name: 'Channel' }));
    await user.click(await screen.findByRole('option', { name: 'In-app' }));
    await screen.findByText('12 total');
    await user.type(screen.getByRole('textbox', { name: 'Type code' }), 'auth.new_sign_in');
    await waitFor(() => {
      expect(router.state.location.search).toContain('typeCode=auth.new_sign_in');
    });
    expect(router.state.location.search).toContain('channel=InApp');
  });

  it('retry queues the delivery and it shows Pending', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    renderPage();
    await screen.findByText('25 total');
    await user.click(within(dataRows()[0]!).getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(success).toHaveBeenCalledWith('Queued to send again');
    });
    await waitFor(() => {
      expect(dataRows()[0]).toHaveTextContent('Pending');
    });
    expect(within(dataRows()[0]!).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('retrying the expired one shows the expired message', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(notify, 'error');
    renderPage();
    await screen.findByText('25 total');
    await user.click(within(dataRows()[1]!).getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(error).toHaveBeenCalledWith('This delivery has expired and can no longer be sent.');
    });
    expect(dataRows()[1]).toHaveTextContent('Dead-lettered');
  });

  it('without delivery.retry there is no Retry button', async () => {
    server.use(mePermissions(['notifications.delivery.view']));
    renderPage();
    await screen.findByText('25 total');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('a recipient links to the user with auth.user.view', async () => {
    renderPage();
    await screen.findByText('25 total');
    expect(screen.getAllByRole('link', { name: 'user-plain' })[0]).toHaveAttribute(
      'href',
      '/console/users/user-plain',
    );
  });
});
