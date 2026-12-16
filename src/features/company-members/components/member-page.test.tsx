import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { CompanyAppsPage } from '@/features/company-devices';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { render, screen, waitFor, within } from '@/test/render';

import { MemberPage } from './member-page';

const renderPage = (memberId: string, auth: MockUserKey = 'companyadmin') =>
  render(<MemberPage />, {
    auth,
    route: `/c/company-a/members/${memberId}`,
    path: '/c/:companyId/members/:memberId',
    routes: [{ path: '/c/:companyId/apps', element: <CompanyAppsPage /> }],
  });

const rowOf = async (app: string) => {
  const row = (await screen.findByText(app)).closest('li');
  expect(row).not.toBeNull();
  return within(row as HTMLElement);
};

describe('member page', () => {
  it("shows the member's details and Warehouse granted with Receiving, Picking", async () => {
    renderPage('member-a-superadmin');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sara Superadmin' }),
    ).toBeInTheDocument();
    expect(screen.getByText('superadmin@example.com')).toBeInTheDocument();
    const warehouse = await rowOf('Warehouse');
    expect(warehouse.getByText('Granted')).toBeInTheDocument();
    expect(warehouse.getByText('Receiving, Picking')).toBeInTheDocument();
    const hr = await rowOf('HR Mobile');
    expect(hr.getByText('Not granted')).toBeInTheDocument();
  });

  it('disable asks for a reason, then shows Disabled with the reason', async () => {
    const user = userEvent.setup();
    renderPage('member-a-user05');
    await screen.findByRole('heading', { level: 1, name: 'User 05' });
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disable member' });

    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));
    expect(
      await within(dialog).findByText(/./, { selector: '[role="alert"], [id$="-message"]' }),
    ).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox'), 'Left the company');
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Left the company')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enable' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disable' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enable' }));
    expect(await screen.findByRole('button', { name: 'Disable' })).toBeInTheDocument();
    expect(screen.queryByText('Left the company')).not.toBeInTheDocument();
  });

  it('disable is not offered for a company admin or for yourself', async () => {
    const admin = renderPage('member-a-companyadmin');
    await screen.findByRole('heading', { level: 1, name: 'Cara Companyadmin' });
    expect(screen.queryByRole('button', { name: /^(Disable|Enable)$/ })).not.toBeInTheDocument();
    admin.unmount();

    // Signed in as superadmin, the superadmin membership is the user's own (an app user).
    renderPage('member-a-superadmin', 'superadmin');
    await screen.findByRole('heading', { level: 1, name: 'Sara Superadmin' });
    expect(screen.queryByRole('button', { name: /^(Disable|Enable)$/ })).not.toBeInTheDocument();
  });

  it('granting HR Mobile with Leave saves and shows it granted', async () => {
    const user = userEvent.setup();
    renderPage('member-a-superadmin');
    const hr = await rowOf('HR Mobile');
    await user.click(hr.getByRole('button', { name: 'Grant' }));
    const dialog = await screen.findByRole('dialog', { name: 'Grant HR Mobile access' });

    await user.click(within(dialog).getByRole('button', { name: 'Grant' }));
    expect(await within(dialog).findByText('Choose at least one module.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Leave' }));
    await user.click(within(dialog).getByRole('button', { name: 'Grant' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(async () => {
      const row = await rowOf('HR Mobile');
      expect(row.getByText('Granted')).toBeInTheDocument();
    });
    expect((await rowOf('HR Mobile')).getByText('Leave')).toBeInTheDocument();
  });

  it('seat limit keeps the dialog and the choices', async () => {
    const user = userEvent.setup();
    renderPage('member-a-user04');
    const warehouse = await rowOf('Warehouse');
    await user.click(warehouse.getByRole('button', { name: 'Grant' }));
    const dialog = await screen.findByRole('dialog', { name: 'Grant Warehouse access' });
    expect(within(dialog).getByText(/3 of 3 seats used/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Granting takes a seat/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('checkbox', { name: 'Stocktake' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Receiving' }));
    await user.click(within(dialog).getByRole('button', { name: 'Grant' }));

    expect(await within(dialog).findByText('No seats are left for this app.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Grant Warehouse access' })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Receiving' })).toBeChecked();
  });

  it('remove access asks first and frees the seat', async () => {
    const user = userEvent.setup();
    const { router } = renderPage('member-a-superadmin');
    const warehouse = await rowOf('Warehouse');
    await user.click(warehouse.getByRole('button', { name: 'Remove access' }));
    const ask = await screen.findByRole('alertdialog');
    await user.click(within(ask).getByRole('button', { name: 'Remove access' }));

    await waitFor(async () => {
      expect((await rowOf('Warehouse')).getByText('Not granted')).toBeInTheDocument();
    });

    await router.navigate('/c/company-a/apps');
    await screen.findByRole('heading', { level: 1, name: 'Apps' });
    const row = (await screen.findByText('Warehouse')).closest('tr');
    expect(within(row as HTMLElement).getByText('2 / 3')).toBeInTheDocument();
  });

  it('an unknown member shows not found with a link to Members', async () => {
    renderPage('member-a-nobody');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/not found/i);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to members' })).toHaveAttribute(
      'href',
      '/c/company-a/members',
    );
  });
});
