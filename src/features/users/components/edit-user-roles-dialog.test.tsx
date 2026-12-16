import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished } from 'vitest';

import { mockDb } from '@/mocks/db';
import { ROLE_IDS } from '@/mocks/fixtures/roles';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { UserPage } from './user-page';

const USER01 = 'user-acme-01';

const renderPage = () =>
  render(<UserPage userId={USER01} />, {
    auth: 'superadmin',
    route: `/console/users/${USER01}`,
    path: '/console/users/:userId',
  });

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole('heading', { level: 1, name: 'User 01' });
  await user.click(screen.getByRole('button', { name: 'Edit roles' }));
  const dialog = await screen.findByRole('dialog', { name: 'Edit roles' });
  await within(dialog).findByRole('checkbox', { name: 'Help desk' });
  return dialog;
};

/** Counts the reads of the signed-in user's own profile (`GET /auth/me`). */
const countMeReads = () => {
  const reads = { count: 0 };
  const record = ({ request }: { request: Request }) => {
    if (request.method === 'GET' && new URL(request.url).pathname.endsWith('/auth/me')) {
      reads.count += 1;
    }
  };
  server.events.on('request:start', record);
  onTestFinished(() => {
    server.events.removeListener('request:start', record);
  });
  return reads;
};

const adminUser = () => {
  const found = mockDb.adminUsers.find((u) => u.id === USER01);
  if (!found) throw new Error('fixture missing');
  return found;
};

describe('edit user roles dialog', () => {
  it('editing roles adds Help desk with If-Match', async () => {
    const user = userEvent.setup();
    const ifMatch: (string | null)[] = [];
    const record = ({ request }: { request: Request }) => {
      if (request.method === 'PUT' && request.url.endsWith(`/users/${USER01}/roles`)) {
        ifMatch.push(request.headers.get('if-match'));
      }
    };
    server.events.on('request:start', record);
    onTestFinished(() => {
      server.events.removeListener('request:start', record);
    });
    renderPage();
    const dialog = await openDialog(user);
    expect(within(dialog).getByRole('checkbox', { name: /^User/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Help desk' })).not.toBeChecked();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Help desk' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(adminUser().roleIds).toEqual(expect.arrayContaining([ROLE_IDS.user, ROLE_IDS.helpDesk]));
    expect(ifMatch).toEqual([`"user-${USER01}-1"`]);
    const roles = await screen.findByRole('region', { name: 'Roles' });
    await within(roles).findByText('Help desk');
  });

  it('changing another user does not read your own permissions again', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    const reads = countMeReads();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Help desk' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(reads.count).toBe(0);
  });

  it('changing your own roles reads your permissions again', async () => {
    const user = userEvent.setup();
    render(<UserPage userId="user-superadmin" />, {
      auth: 'superadmin',
      route: '/console/users/user-superadmin',
      path: '/console/users/:userId',
    });
    await screen.findByRole('heading', { level: 1, name: 'Sara Superadmin' });
    const reads = countMeReads();
    await user.click(screen.getByRole('button', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit roles' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Help desk' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(reads.count).toBe(1);
    });
  });

  it('a 412 on the roles keeps the dialog and Reload shows the current roles', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);

    // Someone else gives the user Help desk after the dialog opened.
    adminUser().roleIds = [ROLE_IDS.user, ROLE_IDS.helpDesk];
    adminUser().version += 1;

    await user.click(within(dialog).getByRole('checkbox', { name: 'Admin' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));
    expect(
      await within(dialog).findByText(
        'This record changed since you opened it. Reload to see the latest version.',
      ),
    ).toBeVisible();
    expect(within(dialog).getByRole('checkbox', { name: 'Admin' })).toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(within(dialog).getByRole('checkbox', { name: 'Help desk' })).toBeChecked();
    });
    expect(within(dialog).getByRole('checkbox', { name: 'Admin' })).not.toBeChecked();
    expect(within(dialog).queryByText(/changed since you opened it/)).not.toBeInTheDocument();
  });

  it('saving with none checked asks first', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('checkbox', { name: /^User/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('Remove every role?')).toBeVisible();
    expect(within(confirm).getByText('The user keeps no permissions.')).toBeVisible();
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(adminUser().roleIds).toEqual([ROLE_IDS.user]);
  });
});
