import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, within } from '@/test/render';

import { FilesPage } from './files-page';

const renderPage = (search = '') =>
  render(<FilesPage />, {
    auth: 'superadmin',
    route: `/console/files${search}`,
    path: '/console/files',
    routes: [{ path: '/console/users/:userId', element: <p>User page</p> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('files page', () => {
  it('lists 10 of 15 files with size and dimensions', async () => {
    renderPage();
    await screen.findByText('15 total');
    expect(dataRows()).toHaveLength(10);
    expect(dataRows()[0]).toHaveTextContent('Image');
    expect(dataRows()[0]).toHaveTextContent('image/png');
    expect(dataRows()[0]).toHaveTextContent(/\d(\.\d)? (KB|MB)/);
    expect(dataRows()[0]).toHaveTextContent('1,920 × 1,080');
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('the Quarantined filter shows one with a danger badge', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('15 total');
    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(await screen.findByRole('option', { name: 'Quarantined' }));
    await screen.findByText('1 total');
    expect(dataRows()).toHaveLength(1);
    expect(within(dataRows()[0]!).getByText('Quarantined')).toHaveAttribute(
      'data-status',
      'Quarantined',
    );
    expect(router.state.location.search).toContain('status=Quarantined');
  });

  it('an owner link goes to the user with auth.user.view and is plain text without it', async () => {
    renderPage();
    await screen.findByText('15 total');
    expect(screen.getAllByRole('link', { name: 'user-acme-01' })[0]).toHaveAttribute(
      'href',
      '/console/users/user-acme-01',
    );
  });

  it('without auth.user.view the owner is plain text', async () => {
    server.use(mePermissions(['files.files.view']));
    renderPage();
    await screen.findByText('15 total');
    expect(screen.queryByRole('link', { name: 'user-acme-01' })).not.toBeInTheDocument();
    expect(screen.getAllByText('user-acme-01').length).toBeGreaterThan(0);
  });
});
