import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { CompanyApp } from '@/features/company-devices';
import { render, screen, within } from '@/test/render';

import { GrantAppDialog } from './grant-app-dialog';

const app: CompanyApp = {
  id: 'capp-x',
  appCode: 'X',
  appName: 'Xylo',
  databaseCode: 'X',
  startDate: '2026-01-01',
  expiryDate: null,
  seatsUsed: 2,
  maxUsers: null,
  status: 'Active',
  statusReason: null,
  modules: [
    { id: 'm2', code: 'B', name: 'Beta', sortOrder: 2, isActive: true },
    { id: 'm1', code: 'A', name: 'Alpha', sortOrder: 1, isActive: true },
    { id: 'm3', code: 'C', name: 'Gamma', sortOrder: 3, isActive: false },
  ],
};

const renderDialog = (
  current?: Parameters<typeof GrantAppDialog>[0]['current'],
  subscription: CompanyApp = app,
) =>
  render(
    <GrantAppDialog
      companyId="company-a"
      memberId="member-a-user01"
      app={subscription}
      current={current}
      open
      onOpenChange={() => undefined}
    />,
    { auth: 'companyadmin' },
  );

describe('grant app dialog', () => {
  it('lists active modules in order, preselects the current grant and shows unlimited seats', async () => {
    renderDialog({
      companyAppId: 'capp-x',
      appCode: 'X',
      expiryDate: null,
      grantedAt: '2026-01-01T00:00:00Z',
      grantedBy: 'u',
      modules: [{ id: 'm2', code: 'B', name: 'Beta', sortOrder: 2, isActive: true }],
    });
    const dialog = await screen.findByRole('dialog', { name: 'Edit Xylo access' });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2);
    expect(
      within(dialog)
        .getAllByRole('checkbox')
        .map((box) => box.id),
    ).toHaveLength(2);
    expect(within(dialog).getByRole('checkbox', { name: 'Beta' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Alpha' })).not.toBeChecked();
    expect(within(dialog).queryByText('Gamma')).not.toBeInTheDocument();
    expect(within(dialog).getByText('2 seats used · Unlimited')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Granting takes a seat/)).not.toBeInTheDocument();
  });

  it('names the subscription end date in the local format', async () => {
    const user = userEvent.setup();
    renderDialog(
      {
        companyAppId: 'capp-x',
        appCode: 'X',
        expiryDate: '2099-01-05',
        grantedAt: '2026-01-01T00:00:00Z',
        grantedBy: 'u',
        modules: [{ id: 'm1', code: 'A', name: 'Alpha', sortOrder: 1, isActive: true }],
      },
      { ...app, expiryDate: '2099-01-01' },
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit Xylo access' });
    await user.click(within(dialog).getByRole('button', { name: 'Access ends (optional)' }));
    await user.click(within(await screen.findByRole('grid')).getByText('20'));

    expect(
      await within(dialog).findByText(
        'The end date cannot be after the subscription ends on Jan 1, 2099.',
      ),
    ).toBeInTheDocument();
  });
});
