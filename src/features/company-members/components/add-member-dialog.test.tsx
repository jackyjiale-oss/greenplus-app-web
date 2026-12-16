import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import type { MemberAccess, MemberLinks } from '../types';
import { MembersPage } from './members-page';

const links: MemberLinks = {
  members: '/c/company-a/members',
  member: (id) => `/c/company-a/members/${id}`,
};

const renderPage = (access: MemberAccess = { canManage: true, canManageAdmins: false }) =>
  render(<MembersPage companyId="company-a" links={links} access={access} />, {
    auth: 'companyadmin',
    route: '/c/company-a/members',
    path: '/c/:companyId/members',
    routes: [{ path: '/c/:companyId/members/:memberId', element: <p>Member page</p> }],
  });

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByText('Cara Companyadmin');
  await user.click(screen.getByRole('button', { name: 'Add member' }));
  return screen.findByRole('dialog', { name: 'Add member' });
};

describe('add member dialog', () => {
  it('describes what happens to a new member and has exactly three fields', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    expect(
      within(dialog).getByText(/added as an app user\. If they have no GreenPlus login yet/),
    ).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole('textbox')
        .map((input) => input.getAttribute('name')),
    ).toEqual(['email', 'displayName', 'employeeCode']);
    expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('sends an app user with a trimmed email, then opens empty again', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.post(apiUrl('/cloud-verify/companies/:companyId/members'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'member-new' }, { status: 201 });
      }),
    );
    const { router } = renderPage();
    let dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Email'), '  trim@acme.test  ');
    await user.type(within(dialog).getByLabelText('Display name'), 'Trim Me');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(body).toMatchObject({
      email: 'trim@acme.test',
      displayName: 'Trim Me',
      memberType: 'AppUser',
    });
    // A successful add opens the new member; come back to the list to add again.
    await screen.findByText('Member page');
    await router.navigate(-1);
    await user.click(await screen.findByRole('button', { name: 'Add member' }));
    dialog = await screen.findByRole('dialog', { name: 'Add member' });
    expect(within(dialog).getByLabelText('Email')).toHaveValue('');
    expect(within(dialog).getByLabelText('Display name')).toHaveValue('');
  });

  it('with canManageAdmins the add dialog sends memberType CompanyAdmin', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.post(apiUrl('/cloud-verify/companies/:companyId/members'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'member-new' }, { status: 201 });
      }),
    );
    renderPage({ canManage: true, canManageAdmins: true });
    const dialog = await openDialog(user);
    expect(within(dialog).getByRole('radio', { name: 'App user' })).toBeChecked();
    await user.click(within(dialog).getByRole('radio', { name: 'Company admin' }));
    expect(
      within(dialog).getByText(
        "A company admin manages this company's members and devices in the company admin portal.",
      ),
    ).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Email'), 'boss@acme.test');
    await user.type(within(dialog).getByLabelText('Display name'), 'Big Boss');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));
    await waitFor(() => {
      expect(body).toMatchObject({ email: 'boss@acme.test', memberType: 'CompanyAdmin' });
    });
  });

  it('adding a member closes the dialog and the list refetches', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    const { router } = renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Email'), 'new.person@acme.test');
    await user.type(within(dialog).getByLabelText('Display name'), 'New Person');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(success).toHaveBeenCalledWith('Member added.');
    expect(await screen.findByText('Member page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(
      '/c/company-a/members/member-a-new-person-acme-test',
    );

    await router.navigate(-1);
    expect(await screen.findByText('27 total')).toBeInTheDocument();
  });

  it('adding an existing email shows the already-member message and keeps the dialog', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Email'), 'user01@acme.test');
    await user.type(within(dialog).getByLabelText('Display name'), 'Someone Else');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This person is already a member.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Email')).toHaveValue('user01@acme.test');
    expect(within(dialog).getByLabelText('Display name')).toHaveValue('Someone Else');
  });

  it('maps the API field errors onto the form and keeps the dialog', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(apiUrl('/cloud-verify/companies/:companyId/members'), () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Validation failed',
            status: 400,
            code: 'validation.failed',
            errors: { DisplayName: ['Name is taken.'] },
          },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Email'), 'a@acme.test');
    await user.type(within(dialog).getByLabelText('Display name'), 'Dup');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));
    expect(await within(dialog).findByText('Name is taken.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('the add form validates email and name', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));
    expect(await within(dialog).findAllByText('This field is required')).toHaveLength(2);

    await user.type(within(dialog).getByLabelText('Email'), 'not-an-email');
    await user.type(within(dialog).getByLabelText('Display name'), 'Name');
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));
    expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
