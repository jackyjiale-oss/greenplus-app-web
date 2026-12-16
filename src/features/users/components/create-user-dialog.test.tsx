import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, within } from '@/test/render';

import { UsersPage } from './users-page';

const renderPage = () =>
  render(<UsersPage />, {
    auth: 'superadmin',
    route: '/console/users',
    path: '/console/users',
    routes: [{ path: '/console/users/:userId', element: <p>User page</p> }],
  });

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Create user' }));
  return screen.findByRole('dialog', { name: 'Create user' });
};

const fill = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  email: string,
  name: string,
) => {
  await user.type(within(dialog).getByLabelText('Email'), email);
  await user.type(within(dialog).getByLabelText('Display name'), name);
};

describe('create user dialog', () => {
  it('creating a user with the Help desk role sends roleIds and lands on the user', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.post(apiUrl('/admin/auth/users'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'user-new' }, { status: 201 });
      }),
    );
    const { router } = renderPage();
    const dialog = await openDialog(user);
    expect(
      within(dialog).getByText('The user gets an email with a link to set a password.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('The user gets the User role')).toBeInTheDocument();
    await fill(user, dialog, 'new.person@acme.test', 'New Person');
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Help desk' }));
    expect(within(dialog).queryByText('The user gets the User role')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    await screen.findByText('User page');
    expect(router.state.location.pathname).toBe('/console/users/user-new');
    expect(body).toEqual({
      email: 'new.person@acme.test',
      displayName: 'New Person',
      locale: 'en',
      roleIds: ['role-helpdesk'],
    });
  });

  it('without assign_roles the dialog has no roles and sends none', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      mePermissions(['auth.user.view', 'auth.user.create']),
      http.post(apiUrl('/admin/auth/users'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'user-new' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openDialog(user);
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('The user gets the User role')).not.toBeInTheDocument();
    await fill(user, dialog, 'plain@acme.test', 'Plain Person');
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    await screen.findByText('User page');
    expect(body).toEqual({ email: 'plain@acme.test', displayName: 'Plain Person', locale: 'en' });
    expect(body).not.toHaveProperty('roleIds');
  });

  it('with assign_roles but without role.view there is no picker and no roleIds', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      mePermissions(['auth.user.view', 'auth.user.create', 'auth.user.assign_roles']),
      http.post(apiUrl('/admin/auth/users'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'user-new' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openDialog(user);
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    await fill(user, dialog, 'plain2@acme.test', 'Plain Two');
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    await screen.findByText('User page');
    expect(body).not.toHaveProperty('roleIds');
  });

  it('an existing email shows the message and keeps the dialog', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await fill(user, dialog, 'user01@acme.test', 'Someone');
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    expect(await within(dialog).findByText(/already in use/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Create user' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Email')).toHaveValue('user01@acme.test');
    expect(screen.queryByText('User page')).not.toBeInTheDocument();
  });

  it('asks for an email and a name before sending anything', async () => {
    const user = userEvent.setup();
    let posted = false;
    server.use(
      http.post(apiUrl('/admin/auth/users'), () => {
        posted = true;
        return HttpResponse.json({ id: 'x' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Email'), 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    expect((await within(dialog).findAllByText(/required|valid email/)).length).toBeGreaterThan(0);
    expect(posted).toBe(false);
  });
});
