import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { render, screen, waitFor, within } from '@/test/render';

import { UserPage } from './user-page';

const USER01 = 'user-acme-01';
const SUSPENDED = 'user-acme-20';
const SUPERADMIN = 'user-superadmin';

const renderPage = (userId: string, auth: MockUserKey = 'superadmin') =>
  render(<UserPage userId={userId} />, {
    auth,
    route: `/console/users/${userId}`,
    path: '/console/users/:userId',
    routes: [{ path: '/console/users', element: <p>Users list</p> }],
  });

const findHeading = (name: string) => screen.findByRole('heading', { level: 1, name });
const statusOf = () => {
  const term = screen.getByText('Status', { selector: 'dt' });
  return within(term.parentElement!);
};

describe('user page', () => {
  it("shows user01's details with the User role", async () => {
    renderPage(USER01);
    await findHeading('User 01');
    expect(screen.getByText('user01@acme.test', { selector: 'p' })).toBeInTheDocument();
    expect(statusOf().getByText('Active')).toBeInTheDocument();
    const roles = screen.getByRole('region', { name: 'Roles' });
    expect(within(roles).getByText('User')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/console/users');
  });

  it('lock asks first, then shows Suspended; Unlock makes them Active', async () => {
    const user = userEvent.setup();
    renderPage(USER01);
    await findHeading('User 01');

    await user.click(screen.getByRole('button', { name: 'Lock' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Lock User 01?')).toBeInTheDocument();
    expect(
      within(dialog).getByText("They are signed out everywhere and can't sign in until unlocked."),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Lock' }));

    await waitFor(() => {
      expect(statusOf().getByText('Suspended')).toBeInTheDocument();
    });
    await user.click(await screen.findByRole('button', { name: 'Unlock' }));
    await waitFor(() => {
      expect(statusOf().getByText('Active')).toBeInTheDocument();
    });
  });

  it('lock and reset MFA are not offered on your own user', async () => {
    renderPage(SUPERADMIN);
    await findHeading('Sara Superadmin');
    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Force password reset' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lock' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reset two-step verification' }),
    ).not.toBeInTheDocument();
  });

  it('Sign out everywhere warns about your own session on your own user only', async () => {
    const user = userEvent.setup();
    renderPage(SUPERADMIN);
    await findHeading('Sara Superadmin');
    await user.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    const own = await screen.findByRole('alertdialog');
    expect(
      within(own).getByText('This signs you out here too, and on every other device.'),
    ).toBeVisible();
    await user.click(within(own).getByRole('button', { name: 'Cancel' }));
  });

  it('Sign out everywhere on another user keeps the plain description', async () => {
    const user = userEvent.setup();
    renderPage(USER01);
    await findHeading('User 01');
    await user.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText('Every device they are signed in on is signed out.'),
    ).toBeVisible();
    expect(within(dialog).queryByText(/signs you out here too/)).not.toBeInTheDocument();
  });

  it('staff locking the super admin shows the refusal and the status stays', async () => {
    const user = userEvent.setup();
    const toast = vi.spyOn(notify, 'error');
    renderPage(SUPERADMIN, 'staff');
    await findHeading('Sara Superadmin');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Lock' }));

    await waitFor(() => {
      expect(toast).toHaveBeenCalledWith(
        'Only an active SuperAdmin may manage a SuperAdmin account.',
      );
    });
    expect(statusOf().getByText('Active')).toBeInTheDocument();
  });

  it('reset two-step verification shows only for a user with MFA', async () => {
    const user = userEvent.setup();
    const first = renderPage(USER01);
    await findHeading('User 01');
    expect(
      screen.queryByRole('button', { name: 'Reset two-step verification' }),
    ).not.toBeInTheDocument();
    first.unmount();

    renderPage(SUPERADMIN, 'staff');
    await findHeading('Sara Superadmin');
    await user.click(screen.getByRole('button', { name: 'Reset two-step verification' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText(/Use this only when they lost their authenticator/),
    ).toBeVisible();
  });

  it('force password reset is disabled while suspended', async () => {
    renderPage(SUSPENDED);
    await findHeading('User 20');
    expect(screen.getByRole('button', { name: 'Force password reset' })).toBeDisabled();
    expect(screen.getByText('Unlock the account first')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
  });

  it('shows the not-found state for an unknown user', async () => {
    renderPage('nobody');
    expect(await screen.findByRole('heading', { level: 1, name: 'User not found' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to Users' })).toHaveAttribute(
      'href',
      '/console/users',
    );
  });
});
