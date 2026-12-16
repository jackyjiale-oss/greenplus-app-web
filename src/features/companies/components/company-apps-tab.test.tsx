import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { CompanyPage } from './company-page';

const renderPage = (companyId = 'company-a') =>
  render(<CompanyPage companyId={companyId} />, {
    auth: 'superadmin',
    route: `/console/companies/${companyId}?tab=apps`,
    path: '/console/companies/:companyId',
  });

const rowOf = async (name: string) => {
  const row = (await screen.findByText(name)).closest('tr');
  if (!row) throw new Error(`row for ${name} missing`);
  return row;
};

const pickOption = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  label: string,
  option: string,
) => {
  await user.click(within(dialog).getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
};

describe('company apps tab', () => {
  it('lists Warehouse with 3 / 3 seats and HR Mobile with Unlimited', async () => {
    renderPage();
    const warehouse = await rowOf('Warehouse');
    expect(within(warehouse).getByText('3 / 3')).toBeVisible();
    expect(within(warehouse).getByText('MAIN')).toBeVisible();
    expect(within(warehouse).getByText('Receiving, Picking, Stocktake (Inactive)')).toBeVisible();
    const hr = await rowOf('HR Mobile');
    expect(within(hr).getByText('1 / Unlimited')).toBeVisible();
    expect(within(hr).getByText('No end date')).toBeVisible();
  });

  it('subscribing Beta to HR Mobile with Leave shows it in the list', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies/company-b/apps'), async ({ request }) => {
        body = await request.clone().json();
        return undefined;
      }),
    );
    renderPage('company-b');
    await rowOf('Warehouse');
    await user.click(screen.getByRole('button', { name: 'Subscribe' }));
    const dialog = await screen.findByRole('dialog', { name: 'Subscribe to an app' });
    await pickOption(user, dialog, 'App', 'HR Mobile');
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Leave' }));
    await user.click(within(dialog).getByRole('button', { name: /Start date/ }));
    await user.click(within(await screen.findByRole('grid')).getByText('20'));
    await user.click(within(dialog).getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const hr = await rowOf('HR Mobile');
    expect(within(hr).getByText('Leave')).toBeVisible();
    expect(within(hr).getByText('0 / Unlimited')).toBeVisible();
    expect(body).toMatchObject({
      appId: 'app-hr',
      databaseId: 'db-beta-main',
      expiryDate: null,
      maxUsers: null,
      moduleIds: ['mod-hr-leave'],
    });
  });

  it('disable asks for a reason and shows Disabled', async () => {
    const user = userEvent.setup();
    renderPage();
    const hr = await rowOf('HR Mobile');
    await user.click(within(hr).getByRole('button', { name: 'Disable HR Mobile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disable app for this company' });
    expect(
      within(dialog).getByText('Members keep their grants and get them back when it is enabled.'),
    ).toBeVisible();
    await user.type(within(dialog).getByLabelText('Reason'), 'Unpaid invoice');
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const after = await rowOf('HR Mobile');
    const badge = await within(after).findByText('Disabled');
    expect(badge).toHaveAttribute('title', 'Unpaid invoice');
    await user.click(within(after).getByRole('button', { name: 'Enable HR Mobile' }));
    expect(await within(await rowOf('HR Mobile')).findByText('Active')).toBeVisible();
  });

  it('shows the list without Subscribe, Edit or Disable to someone who may not manage subscriptions', async () => {
    server.use(mePermissions(['cloudverify.company.view']));
    renderPage();
    await rowOf('Warehouse');
    expect(screen.queryByRole('button', { name: 'Subscribe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Disable / })).not.toBeInTheDocument();
  });
});
