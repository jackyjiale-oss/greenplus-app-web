import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { MemberDevicesTab } from './member-devices-tab';

const renderTab = (memberId = 'member-a-user01') =>
  render(<MemberDevicesTab companyId="company-a" memberId={memberId} canManage />, {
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

  it("says the member's devices are not among the newest 200 when the capped list holds none", async () => {
    const template = mockDb.companyDevices[0]!;
    mockDb.companyDevices = Array.from({ length: 200 }, (_, i) => ({
      ...template,
      id: `device-cap-${String(i)}`,
      deviceId: `hw-cap-${String(i)}`,
    }));
    renderTab('member-a-user03');
    expect(
      await screen.findByText("None of this member's devices are among the newest 200."),
    ).toBeInTheDocument();
    expect(screen.queryByText('This member has no devices yet.')).not.toBeInTheDocument();
  });

  it('a refused reject keeps the dialog open even when the device leaves the list', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(
        apiUrl('/cloud-verify/companies/:companyId/members/:memberId/devices/:deviceId/reject'),
        () => {
          // Gone in the meantime: the refetched list no longer holds it.
          mockDb.companyDevices = mockDb.companyDevices.filter((d) => d.id !== 'device-a-02');
          return HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Not Found',
              status: 404,
              detail: 'The device was not found.',
              code: 'cloudverify.device_not_found',
            },
            { status: 404, headers: { 'Content-Type': 'application/problem+json' } },
          );
        },
      ),
    );
    renderTab();
    await user.click(
      await screen.findByRole('button', { name: "Reject User 01's iPhone 15 of User 01" }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Too late');
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));

    // The open modal hides the page from the accessibility tree, hence `hidden`.
    await waitFor(() => {
      expect(screen.getAllByRole('row', { hidden: true }).slice(1)).toHaveLength(2);
    });
    expect(screen.queryByText("User 01's iPhone 15")).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('The device was not found.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
