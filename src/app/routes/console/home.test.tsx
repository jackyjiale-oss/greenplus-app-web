import { describe, expect, it, vi } from 'vitest';

import type { NavItem } from '@/components/layout';
import { Home, Package } from '@/components/ui/icons';
import { render, screen } from '@/test/render';

import { Component as Companies } from './companies';
import { Component as ConsoleHome } from './home';

// The real console navigation grows as areas are added (and as the generators run in CI), so each
// test sets its own.
const navigation = vi.hoisted(() => ({ items: [] as NavItem[] }));
vi.mock('../../navigation', () => ({
  get consoleNavigation() {
    return navigation.items;
  },
}));

const HOME: NavItem = { labelKey: 'nav.home', icon: Home, to: '/console', end: true };

describe('ConsoleHome', () => {
  it('says no areas are available when the console has only Home', async () => {
    navigation.items = [HOME];
    render(<ConsoleHome />, { auth: 'staff', route: '/console' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();
    expect(screen.getByText('No areas are available to your account yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows one card link per area the user may open, and none for Home', async () => {
    navigation.items = [
      HOME,
      { labelKey: 'nav.users', icon: Package, to: '/console/users' },
      {
        labelKey: 'nav.overview',
        icon: Package,
        to: '/console/roles',
        permission: 'auth.role.manage',
      },
    ];
    render(<ConsoleHome />, { auth: 'staff', route: '/console' });

    expect(await screen.findByRole('link', { name: 'Users' })).toHaveAttribute(
      'href',
      '/console/users',
    );
    // Staff lacks auth.role.manage, so that area stays hidden.
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(
      screen.queryByText('No areas are available to your account yet.'),
    ).not.toBeInTheDocument();
  });

  it('staff sees no Companies link, and /console/companies is forbidden', async () => {
    const actual = await vi.importActual<typeof import('../../navigation')>('../../navigation');
    navigation.items = actual.consoleNavigation;
    const { unmount } = render(<ConsoleHome />, { auth: 'staff', route: '/console' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Console' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Companies' })).not.toBeInTheDocument();
    unmount();

    render(<Companies />, { auth: 'staff', route: '/console/companies' });
    expect(
      await screen.findByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create company' })).not.toBeInTheDocument();
  });

  it('superadmin sees the Companies card, linking to the list', async () => {
    const actual = await vi.importActual<typeof import('../../navigation')>('../../navigation');
    navigation.items = actual.consoleNavigation;
    render(<ConsoleHome />, { auth: 'superadmin', route: '/console' });

    expect(await screen.findByRole('link', { name: 'Companies' })).toHaveAttribute(
      'href',
      '/console/companies',
    );
  });
});
