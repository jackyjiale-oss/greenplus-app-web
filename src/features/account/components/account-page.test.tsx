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
  });
});
