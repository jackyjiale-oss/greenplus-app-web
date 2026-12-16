import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen, waitFor, within } from '@/test/render';

import { CompanyPage } from './company-page';

const renderPage = (companyId = 'company-a', search = '') =>
  render(<CompanyPage companyId={companyId} />, {
    auth: 'superadmin',
    route: `/console/companies/${companyId}${search}`,
    path: '/console/companies/:companyId',
    routes: [{ path: '/console/companies', element: <p>Companies list</p> }],
  });

describe('company page', () => {
  it("shows Acme's details and its two databases", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' })).toBeVisible();
    expect(screen.getAllByText('ACME').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Members' })).toHaveAttribute(
      'href',
      '/console/companies/company-a/members',
    );
    expect(screen.getByRole('link', { name: 'Devices' })).toHaveAttribute(
      'href',
      '/console/companies/company-a/devices',
    );
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Overview', 'Server', 'Databases', 'Apps']);

    await user.click(screen.getByRole('tab', { name: 'Databases' }));
    const table = await screen.findByRole('table');
    expect(within(table).getByText('ACME_MAIN')).toBeVisible();
    expect(within(table).getByText('Payroll and HR')).toBeVisible();
    expect(within(table).getAllByText('Active')).toHaveLength(2);
  });

  it('disable asks for a reason, then shows Disabled with the reason; Enable restores it', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' });
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disable company' });
    await user.type(within(dialog).getByLabelText('Reason'), 'Unpaid invoices');
    await user.click(within(dialog).getByRole('button', { name: 'Disable company' }));

    expect(await screen.findByText('Disabled')).toBeVisible();
    expect(screen.getByText('Unpaid invoices')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await waitFor(() => {
      expect(screen.queryByText('Unpaid invoices')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Active')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Disable' })).toBeVisible();
  });

  it('an unknown company shows not found with a link to Companies', async () => {
    renderPage('nope');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Company not found' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to Companies' })).toHaveAttribute(
      'href',
      '/console/companies',
    );
  });
});
