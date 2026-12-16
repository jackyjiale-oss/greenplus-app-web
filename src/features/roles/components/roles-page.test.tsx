import userEvent from '@testing-library/user-event';
import { useParams } from 'react-router';
import { describe, expect, it } from 'vitest';

import { render, screen, within } from '@/test/render';

import { RolePage } from './role-page';
import { RolesPage } from './roles-page';

function RoleRoute() {
  const { roleId = '' } = useParams();
  return <RolePage roleId={roleId} />;
}

const renderPage = (search = '') =>
  render(<RolesPage />, {
    auth: 'superadmin',
    route: `/console/roles${search}`,
    path: '/console/roles',
    routes: [{ path: '/console/roles/:roleId', element: <RoleRoute /> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('roles page', () => {
  it('lists the four roles by name with Help desk not marked System', async () => {
    renderPage();
    await screen.findByRole('link', { name: 'Help desk' });
    const rows = dataRows();
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => within(row).getAllByRole('link')[0]?.textContent)).toEqual([
      'Admin',
      'Help desk',
      'SuperAdmin',
      'User',
    ]);
    expect(screen.getByRole('link', { name: 'Help desk' })).toHaveAttribute(
      'href',
      '/console/roles/role-helpdesk',
    );
    expect(within(rows[0]!).getByText('System')).toBeInTheDocument();
    expect(within(rows[1]!).queryByText('System')).not.toBeInTheDocument();
    // The Help desk row also shows its two permissions.
    expect(within(rows[1]!).getByText('2')).toBeInTheDocument();
  });

  it('sorts Z to A and keeps the sort in the URL', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByRole('link', { name: 'Help desk' });
    await user.click(screen.getByRole('combobox', { name: 'Sort by' }));
    await user.click(await screen.findByRole('option', { name: 'Name Z–A' }));
    await screen.findByText('User', { selector: 'a' });
    expect(within(dataRows()[0]!).getAllByRole('link')[0]).toHaveTextContent('User');
    expect(router.state.location.search).toContain('sort=-name');
  });

  it('creating Auditors lands on its page with no permissions', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByRole('link', { name: 'Help desk' });
    await user.click(screen.getByRole('button', { name: 'Create role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Auditors');
    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'Reads the logs');
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }));

    await screen.findByRole('heading', { level: 1, name: 'Auditors' });
    expect(router.state.location.pathname).toBe('/console/roles/role-auditors');
    const checkboxes = await screen.findAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThan(0);
    for (const checkbox of checkboxes) expect(checkbox).not.toBeChecked();
  });

  it('a taken name stays in the dialog with the API message', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('link', { name: 'Help desk' });
    await user.click(screen.getByRole('button', { name: 'Create role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'help DESK');
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/already in use/);
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('help DESK');
  });

  it('a name is required', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('link', { name: 'Help desk' });
    await user.click(screen.getByRole('button', { name: 'Create role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    await user.click(within(dialog).getByRole('button', { name: 'Create role' }));
    expect(await within(dialog).findByText(/required/i)).toBeVisible();
  });
});
