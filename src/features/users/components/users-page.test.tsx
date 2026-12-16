import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { initialAdminUsers } from '@/mocks/fixtures/admin-users';
import { render, screen, within } from '@/test/render';

import { UsersPage } from './users-page';

const renderPage = (search = '') =>
  render(<UsersPage />, {
    auth: 'superadmin',
    route: `/console/users${search}`,
    path: '/console/users',
    routes: [{ path: '/console/users/:userId', element: <p>User page</p> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);
const all = initialAdminUsers();

describe('users page', () => {
  it('lists 10 users newest first and pages on', async () => {
    const user = userEvent.setup();
    renderPage();
    const newest = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    await screen.findByText(newest[0]!.email);
    expect(dataRows()).toHaveLength(10);
    expect(screen.getByText(`${all.length} total`)).toBeInTheDocument();
    expect(dataRows()[0]).toHaveTextContent(newest[0]!.email);
    expect(dataRows()[1]).toHaveTextContent(newest[1]!.email);
    expect(screen.getByRole('link', { name: newest[0]!.email })).toHaveAttribute(
      'href',
      `/console/users/${newest[0]!.id}`,
    );

    await user.click(screen.getByRole('button', { name: /Next/ }));
    await screen.findByText(newest[10]!.email);
    expect(screen.queryByText(newest[0]!.email)).not.toBeInTheDocument();
  });

  it('searching user0 narrows to the user0x logins and keeps ?search=', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText(`${all.length} total`);
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'user0');
    const expected = all.filter((u) => u.email.toLowerCase().startsWith('user0'));
    expect(expected.length).toBeGreaterThan(0);
    await screen.findByText(`${expected.length} total`);
    expect(dataRows()).toHaveLength(Math.min(expected.length, 10));
    for (const row of dataRows())
      expect(within(row).getAllByRole('link')[0]).toHaveTextContent(/^user0/);
    expect(router.state.location.search).toContain('search=user0');
  });

  it('the Suspended filter shows user20 with Suspended', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText(`${all.length} total`);
    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(await screen.findByRole('option', { name: 'Suspended' }));
    await screen.findByText('1 total');
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0]).toHaveTextContent('user20@acme.test');
    expect(within(dataRows()[0]!).getByText('Suspended')).toBeInTheDocument();
    expect(router.state.location.search).toContain('status=Suspended');
  });
});
