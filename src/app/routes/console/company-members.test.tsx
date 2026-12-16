import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { Component as CompanyDevices } from './company-devices';
import { Component as CompanyMembers } from './company-members';

const renderMembers = (companyId = 'company-a') =>
  render(<CompanyMembers />, {
    auth: 'superadmin',
    route: `/console/companies/${companyId}/members`,
    path: '/console/companies/:companyId/members',
    routes: [
      {
        path: '/console/companies/:companyId/members/:memberId',
        element: <p>Member page</p>,
      },
    ],
  });

describe('console company members', () => {
  it("the console members page lists Acme's members with Companies › Acme Sdn Bhd crumbs", async () => {
    renderMembers();
    expect(await screen.findByText('Cara Companyadmin')).toBeVisible();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const companies = within(crumbs).getByRole('link', { name: 'Companies' });
    expect(companies).toHaveAttribute('href', '/console/companies');
    expect(await within(crumbs).findByRole('link', { name: 'Acme Sdn Bhd' })).toHaveAttribute(
      'href',
      '/console/companies/company-a',
    );
    expect(within(crumbs).getByText('Members')).toBeVisible();
    // A member row opens the console's member page.
    expect(screen.getByRole('link', { name: 'Cara Companyadmin' })).toHaveAttribute(
      'href',
      '/console/companies/company-a/members/member-a-companyadmin',
    );
  });

  it('a superadmin can add a company admin from the console', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.post(apiUrl('/cloud-verify/companies/:companyId/members'), async ({ request }) => {
        body = await request.clone().json();
        return undefined;
      }),
    );
    renderMembers();
    await screen.findByText('Cara Companyadmin');
    await user.click(screen.getByRole('button', { name: 'Add member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    await user.click(within(dialog).getByRole('radio', { name: 'Company admin' }));
    await user.type(within(dialog).getByLabelText('Email'), 'boss@acme.test');
    await user.type(within(dialog).getByLabelText('Display name'), 'Big Boss');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));
    await waitFor(() => {
      expect(body).toMatchObject({ email: 'boss@acme.test', memberType: 'CompanyAdmin' });
    });
    expect(await screen.findByText('Member page')).toBeVisible();
  });

  it('without cloudverify.member.manage the page lists but offers no Add member', async () => {
    server.use(mePermissions(['cloudverify.company.view']));
    renderMembers();
    await screen.findByText('Cara Companyadmin');
    expect(screen.queryByRole('button', { name: 'Add member' })).not.toBeInTheDocument();
  });

  it('refuses someone without cloudverify.company.view', async () => {
    server.use(mePermissions([]));
    renderMembers();
    expect(await screen.findByText("You don't have access to this page")).toBeVisible();
    expect(screen.queryByText('Cara Companyadmin')).not.toBeInTheDocument();
  });

  it('the devices page has Companies › Acme Sdn Bhd › Devices crumbs and links members to the console', async () => {
    render(<CompanyDevices />, {
      auth: 'superadmin',
      route: '/console/companies/company-a/devices',
      path: '/console/companies/:companyId/devices',
    });
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(await within(crumbs).findByRole('link', { name: 'Acme Sdn Bhd' })).toBeVisible();
    expect(within(crumbs).getByText('Devices')).toBeVisible();
    const link = (await screen.findAllByRole('link', { name: /Companyadmin|User/ }))[0];
    expect(link?.getAttribute('href')).toMatch(/^\/console\/companies\/company-a\/members\//);
  });
});
