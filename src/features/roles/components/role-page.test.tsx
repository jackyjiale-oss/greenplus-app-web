import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { ROLE_IDS } from '@/mocks/fixtures/roles';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { RolePage } from './role-page';

const renderPage = (roleId: string = ROLE_IDS.helpDesk) =>
  render(<RolePage roleId={roleId} />, {
    auth: 'superadmin',
    route: `/console/roles/${roleId}`,
    path: '/console/roles/:roleId',
    routes: [{ path: '/console/roles', element: <p>Roles list</p> }],
  });

const findHeading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('role page', () => {
  it('Admin shows no Edit or Delete but its permissions are editable', async () => {
    renderPage(ROLE_IDS.admin);
    await findHeading('Admin');
    expect(screen.getByText('System', { selector: 'div *' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: /auth\.user\.view/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save permissions' })).toBeInTheDocument();
  });

  it('shows the name and description and a link back to Roles', async () => {
    renderPage();
    await findHeading('Help desk');
    expect(screen.getByText('Looks users up and resets their passwords.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Roles' })).toHaveAttribute('href', '/console/roles');
    expect(screen.queryByText('System')).not.toBeInTheDocument();
  });

  it('Edit renames the role with If-Match', async () => {
    const user = userEvent.setup();
    renderPage();
    await findHeading('Help desk');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit role' });
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'Service desk');
    await user.click(within(dialog).getByRole('button', { name: 'Save role' }));
    await findHeading('Service desk');
    expect(mockDb.roles.find((r) => r.id === ROLE_IDS.helpDesk)?.name).toBe('Service desk');
  });

  it('Edit is disabled with a hint while the permission choices are unsaved', async () => {
    const user = userEvent.setup();
    renderPage();
    await findHeading('Help desk');
    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(edit).toBeEnabled();
    await user.click(await screen.findByRole('checkbox', { name: /audit\.trails\.view/ }));
    expect(edit).toBeDisabled();
    expect(edit).toHaveAccessibleDescription(
      'Save the permission changes below before editing the role.',
    );
    await user.click(screen.getByRole('button', { name: 'Save permissions' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
    });
  });

  it('a 412 on Edit shows the stale message and Reload shows the current name', async () => {
    const user = userEvent.setup();
    renderPage();
    await findHeading('Help desk');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit role' });

    const role = mockDb.roles.find((r) => r.id === ROLE_IDS.helpDesk)!;
    role.name = 'Front desk';
    role.version += 1;

    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), ' More');
    await user.click(within(dialog).getByRole('button', { name: 'Save role' }));
    expect(await within(dialog).findByText(/changed since you opened it/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Front desk');
    });
  });

  it('deleting Help desk asks first and returns to Roles', async () => {
    const user = userEvent.setup();
    renderPage();
    await findHeading('Help desk');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('Delete Help desk?')).toBeVisible();
    expect(within(confirm).getByText('Users in this role lose its permissions.')).toBeVisible();
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(mockDb.roles.some((r) => r.id === ROLE_IDS.helpDesk)).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    );
    expect(await screen.findByText('Roles list')).toBeInTheDocument();
    expect(mockDb.roles.some((r) => r.id === ROLE_IDS.helpDesk)).toBe(false);
  });

  it('a role that does not exist shows Role not found', async () => {
    renderPage('role-missing');
    expect(await screen.findByRole('heading', { level: 1, name: 'Role not found' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to Roles' })).toHaveAttribute(
      'href',
      '/console/roles',
    );
  });

  it('without auth.role.manage there is no Edit, Delete or Save', async () => {
    server.use(mePermissions(['auth.role.view', 'auth.permission.view']));
    renderPage();
    await findHeading('Help desk');
    await screen.findByText('auth.user.view');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save permissions' })).not.toBeInTheDocument();
  });
});
