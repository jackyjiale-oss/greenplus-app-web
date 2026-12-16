import { describe, expect, it } from 'vitest';

import { render, screen, within } from '@/test/render';

import { CompanyAppsPage } from './company-apps-page';

const renderPage = () =>
  render(<CompanyAppsPage />, {
    auth: 'companyadmin',
    route: '/c/company-a/apps',
    path: '/c/:companyId/apps',
  });

describe('company apps page', () => {
  it('lists Warehouse with 3 / 3 seats and Receiving, Picking', async () => {
    renderPage();
    const row = (await screen.findByText('Warehouse')).closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('3 / 3')).toBeInTheDocument();
    expect(cells.getByText('Receiving, Picking')).toBeInTheDocument();
    expect(cells.queryByText(/Stocktake/)).not.toBeInTheDocument();
  });

  it('shows Unlimited and No end date for HR Mobile', async () => {
    renderPage();
    const row = (await screen.findByText('HR Mobile')).closest('tr');
    const cells = within(row as HTMLElement);
    expect(cells.getByText(/^\d+ \/ Unlimited$/)).toBeInTheDocument();
    expect(cells.getByText('No end date')).toBeInTheDocument();
  });
});
