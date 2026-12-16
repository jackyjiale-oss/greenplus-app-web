import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen, waitFor, within } from '@/test/render';

import { CompanyPage } from './company-page';

const SECRET = 'Sup3rSecretPassw0rd';

const renderPage = (companyId = 'company-a') =>
  render(<CompanyPage companyId={companyId} />, {
    auth: 'superadmin',
    route: `/console/companies/${companyId}?tab=server`,
    path: '/console/companies/:companyId',
  });

describe('company server tab', () => {
  it('says there is no server login yet for a company without one', async () => {
    const user = userEvent.setup();
    renderPage('company-b');
    expect(await screen.findByText('No server login yet.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Set connection string' }));
    expect(await screen.findByRole('dialog', { name: 'Set connection string' })).toBeVisible();
  });

  it('setting the connection string shows the server and never the string', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderPage();
    await screen.findByRole('button', { name: 'Replace connection string' });
    await user.click(screen.getByRole('button', { name: 'Replace connection string' }));
    const dialog = await screen.findByRole('dialog', { name: 'Replace connection string' });
    expect(
      within(dialog).getByText(
        "The connection string is encrypted when saved and can't be shown again.",
      ),
    ).toBeVisible();
    const input = within(dialog).getByLabelText('Connection string');
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveValue('');
    await user.type(input, `Server=newhost.example;Database=x;User Id=sa;Password=${SECRET}`);
    await user.click(within(dialog).getByRole('button', { name: 'Save connection string' }));

    expect(await screen.findByText('newhost.example')).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(document.body.innerHTML).not.toContain(SECRET);
    const cache = JSON.stringify([
      ...queryClient
        .getQueryCache()
        .getAll()
        .map((q) => [q.queryKey, q.state.data]),
      ...queryClient
        .getMutationCache()
        .getAll()
        .map((m) => [m.state.variables, m.state.data]),
    ]);
    expect(cache).not.toContain(SECRET);
    expect(cache).not.toContain('Password=');

    // Opening the dialog again starts empty.
    await user.click(screen.getByRole('button', { name: 'Replace connection string' }));
    const again = await screen.findByRole('dialog', { name: 'Replace connection string' });
    expect(within(again).getByLabelText('Connection string')).toHaveValue('');
  });

  it('keeps the dialog and shows the message when the string is refused', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Replace connection string' }));
    const dialog = await screen.findByRole('dialog', { name: 'Replace connection string' });
    await user.type(within(dialog).getByLabelText('Connection string'), 'nonsense');
    await user.click(within(dialog).getByRole('button', { name: 'Save connection string' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'not a valid SQL Server connection string',
    );
  });
});
