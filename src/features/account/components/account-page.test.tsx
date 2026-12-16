import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { AccountPage } from './account-page';

describe('account page', () => {
  it('has one h1 and the Profile and Password tabs', async () => {
    render(<AccountPage signOutTo="/console/login" />, {
      auth: 'staff',
      route: '/console/account',
      path: '/console/account',
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('tab', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Password' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sessions' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Devices' })).toBeInTheDocument();
  });

  it('drops the list params when switching between the Sessions and Devices lists', async () => {
    const user = userEvent.setup();
    const { router } = render(<AccountPage signOutTo="/console/login" />, {
      auth: 'superadmin',
      route: '/console/account?tab=sessions&pageSize=10&cursor=Mg&sort=-lastSeenAt',
      path: '/console/account',
    });

    // Neither the cursor, the page size nor the sort of one list reaches the other.
    await user.click(await screen.findByRole('tab', { name: 'Devices' }));
    expect(await screen.findByText('Chrome on Windows')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?tab=devices');
    await user.click(screen.getByRole('tab', { name: 'Sessions' }));
    expect(await screen.findByText('This session')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?tab=sessions');
  });
});
