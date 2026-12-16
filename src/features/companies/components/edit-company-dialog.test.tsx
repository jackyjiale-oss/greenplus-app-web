import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { render, screen, waitFor, within } from '@/test/render';

import { CompanyPage } from './company-page';

const renderPage = () =>
  render(<CompanyPage companyId="company-a" />, {
    auth: 'superadmin',
    route: '/console/companies/company-a',
    path: '/console/companies/:companyId',
  });

const openEdit = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' });
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const dialog = await screen.findByRole('dialog', { name: 'Edit company' });
  expect(within(dialog).getByLabelText('Name')).toHaveValue('Acme Sdn Bhd');
  return dialog;
};

describe('edit company dialog', () => {
  it('editing the name saves and the header shows the new name', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openEdit(user);
    const name = within(dialog).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Acme Holdings');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Holdings' })).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('a 412 on save keeps the form, and Reload shows the new values', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openEdit(user);

    // Someone else saves the record after the dialog opened.
    const company = mockDb.companies.find((c) => c.id === 'company-a');
    if (!company) throw new Error('fixture missing');
    company.name = 'Changed elsewhere';
    company.version += 1;

    const name = within(dialog).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'My edit');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(
      await within(dialog).findByText(
        'This record changed since you opened it. Reload to see the latest version.',
      ),
    ).toBeVisible();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('My edit');

    await user.click(within(dialog).getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Name')).toHaveValue('Changed elsewhere');
    });
    expect(within(dialog).queryByText(/changed since you opened it/)).not.toBeInTheDocument();

    // The reloaded ETag lets the next save through.
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
