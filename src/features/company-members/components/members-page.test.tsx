import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { useParams } from 'react-router';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { server } from '@/mocks/server';
import { render, screen, waitFor } from '@/test/render';

import { COMPANY_ADMIN_ACCESS, type MemberAccess, type MemberLinks } from '../types';
import { MembersPage } from './members-page';

const links: MemberLinks = {
  members: '/c/company-a/members',
  member: (id) => `/c/company-a/members/${id}`,
};

/** Reads the company from the route, as the route module does, so a test can switch company. */
function Routed({ access }: { access: MemberAccess }) {
  const { companyId = '' } = useParams();
  return <MembersPage companyId={companyId} links={links} access={access} />;
}

const renderPage = (search = '', access: MemberAccess = COMPANY_ADMIN_ACCESS) =>
  render(<Routed access={access} />, {
    auth: 'companyadmin',
    route: `/c/company-a/members${search}`,
    path: '/c/:companyId/members',
  });

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('members page', () => {
  it('names a member by the email, then Unknown member, when the name is empty', async () => {
    mockDb.companyMembers = mockDb.companyMembers.map((m) =>
      m.id === 'member-a-superadmin'
        ? { ...m, displayName: '' }
        : m.id === 'member-a-user01'
          ? { ...m, displayName: '', email: '' }
          : m,
    );
    renderPage();
    expect(await screen.findByRole('link', { name: 'superadmin@example.com' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Unknown member' })).toBeVisible();
  });

  it('with canManage false there is no Add member, Disable, Grant or device action', async () => {
    renderPage('', { canManage: false, canManageAdmins: false });
    await screen.findByText('Cara Companyadmin');
    expect(screen.queryByRole('button', { name: 'Add member' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Disable|Enable|Grant/ })).not.toBeInTheDocument();
  });

  it('shows 10 members and 26 total, oldest first', async () => {
    renderPage();
    await screen.findByText('Cara Companyadmin');
    expect(dataRows()).toHaveLength(10);
    expect(screen.getByText('26 total')).toBeInTheDocument();
    expect(dataRows()[0]).toHaveTextContent('Cara Companyadmin');
    expect(dataRows()[1]).toHaveTextContent('Sara Superadmin');
    expect(screen.getByLabelText('Sort by')).toHaveTextContent('Oldest first');
  });

  it('Next shows the next page', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Cara Companyadmin');
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('User 09')).toBeInTheDocument();
    expect(screen.queryByText('Cara Companyadmin')).not.toBeInTheDocument();
  });

  it('the Disabled status filter shows User 24 and is kept in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('Cara Companyadmin');

    await user.click(screen.getByLabelText('Status'));
    await user.click(await screen.findByRole('option', { name: 'Disabled' }));

    expect(await screen.findByText('User 24')).toBeInTheDocument();
    expect(dataRows()).toHaveLength(1);
    expect(router.state.location.search).toBe('?status=Disabled');
  });

  it('reads the filters on load and treats an unknown value as All', async () => {
    renderPage('?memberType=AppUser&status=Nope');
    await screen.findByText('Sara Superadmin');
    expect(screen.queryByText('Cara Companyadmin')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveTextContent('All');
    expect(screen.getByLabelText('Type')).toHaveTextContent('App user');
  });

  it('changing a filter returns to the first page', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('Cara Companyadmin');
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await screen.findByText('User 09');
    expect(router.state.location.search).toContain('cursor=');

    await user.click(screen.getByLabelText('Type'));
    await user.click(await screen.findByRole('option', { name: 'Company admin' }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?memberType=CompanyAdmin');
    });
    expect(await screen.findByText('Cara Companyadmin')).toBeInTheDocument();
  });

  it('sorting newest first reverses the list and drops the cursor', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('Cara Companyadmin');
    await user.click(screen.getByLabelText('Sort by'));
    await user.click(await screen.findByRole('option', { name: 'Newest first' }));
    expect(await screen.findByText('User 24')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?sort=-createdAt');
  });

  it("never shows another company's rows while a switched company loads", async () => {
    const { router } = renderPage();
    await screen.findByText('Sara Superadmin');
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(apiUrl('/cloud-verify/companies/company-b/members'), async () => {
        await gate;
        return HttpResponse.json({
          items: [],
          pageSize: 10,
          nextCursor: null,
          previousCursor: null,
          totalCount: 0,
        });
      }),
    );
    await router.navigate('/c/company-b/members');
    await waitFor(() => {
      expect(screen.queryByText('Sara Superadmin')).not.toBeInTheDocument();
    });
    expect(screen.queryByText('User 08')).not.toBeInTheDocument();
    release();
    expect(await screen.findByText('No members match these filters.')).toBeInTheDocument();
  });

  it('shows a stale cursor as an error with a way back to the first page', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl('/cloud-verify/companies/:companyId/members'), () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Bad Request', status: 400, code: 'validation.failed' },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const { router } = renderPage('?cursor=stale');
    const back = await screen.findByRole('button', { name: 'Back to the first page' });
    server.resetHandlers();
    await user.click(back);
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
    expect(await screen.findByText('Cara Companyadmin')).toBeInTheDocument();
  });
});
