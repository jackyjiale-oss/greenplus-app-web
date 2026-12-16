import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { CompanyAppsPage } from '@/features/company-devices';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { COMPANY_ADMIN_ACCESS, type MemberAccess, type MemberLinks } from '../types';
import { MemberPage } from './member-page';

const links: MemberLinks = {
  members: '/c/company-a/members',
  member: (id) => `/c/company-a/members/${id}`,
};

const renderPage = (
  memberId: string,
  auth: MockUserKey = 'companyadmin',
  access: MemberAccess = COMPANY_ADMIN_ACCESS,
) =>
  render(<MemberPage companyId="company-a" memberId={memberId} links={links} access={access} />, {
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

  it('with canManage false there is no Add member, Disable, Grant or device action', async () => {
    renderPage('member-a-user05', 'companyadmin', { canManage: false, canManageAdmins: false });
    await screen.findByRole('heading', { level: 1, name: 'User 05' });
    await rowOf('Warehouse');
    expect(screen.queryByRole('button', { name: /^(Disable|Enable)$/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Grant|Edit access|Remove access/ }),
    ).not.toBeInTheDocument();
  });

  it('with canManageAdmins a company admin member can be disabled, but not your own membership', async () => {
    const access = { canManage: true, canManageAdmins: true };
    // Signed in as superadmin, the company admin is somebody else's membership.
    const other = renderPage('member-a-companyadmin', 'superadmin', access);
    await screen.findByRole('heading', { level: 1, name: 'Cara Companyadmin' });
    expect(screen.getByRole('button', { name: 'Disable' })).toBeInTheDocument();
    other.unmount();

    renderPage('member-a-companyadmin', 'companyadmin', access);
    await screen.findByRole('heading', { level: 1, name: 'Cara Companyadmin' });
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
    expect(within(dialog).getByText('3 of 3 seats used · No seats left')).toBeInTheDocument();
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

  it('names the member by the email, then Unknown member, when the name is empty', async () => {
    mockDb.companyMembers = mockDb.companyMembers.map((m) =>
      m.id === 'member-a-user05' ? { ...m, displayName: '', email: '' } : m,
    );
    renderPage('member-a-user05');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Unknown member' }),
    ).toBeInTheDocument();
  });

  it('says No seats left next to Grant only for a full app the member does not hold', async () => {
    renderPage('member-a-user04');
    const warehouse = await rowOf('Warehouse');
    expect(warehouse.getByText('No seats left')).toBeInTheDocument();
    expect(warehouse.getByRole('button', { name: 'Grant' })).toBeEnabled();
    expect((await rowOf('HR Mobile')).queryByText('No seats left')).not.toBeInTheDocument();
  });

  it('does not say No seats left for an app the member already holds', async () => {
    renderPage('member-a-superadmin');
    const warehouse = await rowOf('Warehouse');
    expect(warehouse.getByRole('button', { name: 'Edit access' })).toBeInTheDocument();
    expect(warehouse.queryByText('No seats left')).not.toBeInTheDocument();
  });

  it('after a seat-limit refusal the dialog shows the refreshed seats', async () => {
    const user = userEvent.setup();
    // Two of three seats are used when the page loads ...
    const taken = mockDb.memberGrants.find((g) => g.memberId === 'member-a-user02');
    mockDb.memberGrants = mockDb.memberGrants.filter((g) => g !== taken);
    server.use(
      http.post(
        apiUrl('/cloud-verify/companies/:companyId/members/:memberId/apps/:companyAppId/grant'),
        () => {
          // ... and someone takes the last one before this grant arrives.
          if (taken) mockDb.memberGrants = [...mockDb.memberGrants, taken];
          return HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Conflict',
              status: 409,
              detail: 'No seats are left for this app.',
              code: 'cloudverify.seat_limit_reached',
            },
            { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
          );
        },
      ),
    );
    renderPage('member-a-user04');
    const warehouse = await rowOf('Warehouse');
    await user.click(warehouse.getByRole('button', { name: 'Grant' }));
    const dialog = await screen.findByRole('dialog', { name: 'Grant Warehouse access' });
    expect(within(dialog).getByText('2 of 3 seats used')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Receiving' }));
    await user.click(within(dialog).getByRole('button', { name: 'Grant' }));

    expect(await within(dialog).findByText('No seats are left for this app.')).toBeInTheDocument();
    expect(
      await within(dialog).findByText('3 of 3 seats used · No seats left'),
    ).toBeInTheDocument();
  });

  it('a grant holding only the inactive Stocktake module preselects nothing and is not sent', async () => {
    const user = userEvent.setup();
    mockDb.memberGrants = mockDb.memberGrants.map((g) =>
      g.memberId === 'member-a-user02' ? { ...g, moduleIds: ['mod-wh-stocktake'] } : g,
    );
    renderPage('member-a-user02');
    const warehouse = await rowOf('Warehouse');
    await user.click(warehouse.getByRole('button', { name: 'Edit access' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Warehouse access' });
    expect(within(dialog).getByRole('checkbox', { name: 'Receiving' })).not.toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Picking' })).not.toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Choose at least one module.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Receiving' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(mockDb.memberGrants.find((g) => g.memberId === 'member-a-user02')?.moduleIds).toEqual([
      'mod-wh-receiving',
    ]);
  });
});
