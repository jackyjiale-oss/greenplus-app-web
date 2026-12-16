import { describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { render, screen, within } from '@/test/render';

import { MemberDevicesTab } from './member-devices-tab';

const renderTab = (memberId = 'member-a-user01') =>
  render(<MemberDevicesTab companyId="company-a" memberId={memberId} />, {
    auth: 'companyadmin',
    route: `/c/company-a/members/${memberId}`,
    path: '/c/:companyId/members/:memberId',
  });

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('member devices tab', () => {
  it("shows User 01's three devices with their statuses", async () => {
    renderTab();
    await screen.findByText("User 01's Pixel 8");
    const rows = dataRows();
    expect(rows).toHaveLength(3);
    const pending = screen.getByText("User 01's Pixel 8").closest('tr');
    expect(within(pending as HTMLElement).getByText('Pending')).toBeInTheDocument();
    const second = screen.getByText("User 01's iPhone 15").closest('tr');
    expect(within(second as HTMLElement).getByText('Pending')).toBeInTheDocument();
    const approved = screen.getByText("User 01's Galaxy A54").closest('tr');
    expect(within(approved as HTMLElement).getByText('Approved')).toBeInTheDocument();
    expect(screen.queryByText("User 01's iPhone 13")).not.toBeInTheDocument();
    expect(screen.queryByText(/most recent devices/)).not.toBeInTheDocument();
  });

  it('says so when the member has no devices', async () => {
    renderTab('member-a-user03');
    expect(await screen.findByText('This member has no devices yet.')).toBeInTheDocument();
  });

  it('shows the cap note when the company list holds 200 rows', async () => {
    const template = mockDb.companyDevices[0]!;
    mockDb.companyDevices = Array.from({ length: 200 }, (_, i) => ({
      ...template,
      id: `device-cap-${String(i)}`,
      deviceId: `hw-cap-${String(i)}`,
    }));
    renderTab();
    expect(await screen.findByText(/most recent devices/)).toBeInTheDocument();
  });
});
