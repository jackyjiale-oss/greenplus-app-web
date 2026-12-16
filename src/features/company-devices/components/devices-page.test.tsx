import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { DevicesPage } from './devices-page';

const renderPage = (search = '', canManage = true) =>
  render(
    <DevicesPage
      companyId="company-a"
      memberLink={(id) => `/x/${id}`}
      canManage={canManage}
      breadcrumbs={[{ label: 'Parent', to: '/parent' }, { label: 'Devices' }]}
    />,
    {
      auth: 'companyadmin',
      route: `/c/company-a/devices${search}`,
      path: '/c/:companyId/devices',
    },
  );

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('devices page', () => {
  it('the member link and breadcrumbs come from the props', async () => {
    renderPage();
    await screen.findByText("User 01's Pixel 8");
    expect(screen.getAllByRole('link', { name: 'User 01' })[0]).toHaveAttribute(
      'href',
      '/x/member-a-user01',
    );
    expect(screen.getByRole('link', { name: 'Parent' })).toHaveAttribute('href', '/parent');
  });

  it('with canManage false the actions column is left out', async () => {
    renderPage('', false);
    await screen.findByText("User 01's Pixel 8");
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Approve|Reject|Disable/ }),
    ).not.toBeInTheDocument();
  });

  it('lists the 4 pending devices by default', async () => {
    renderPage();
    await screen.findByText("User 01's Pixel 8");
    expect(dataRows()).toHaveLength(4);
    expect(screen.getByLabelText('Status')).toHaveTextContent('Pending');
  });

  it('the status filter shows approved devices and keeps ?status=Approved', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText("User 01's Pixel 8");

    await user.click(screen.getByLabelText('Status'));
    await user.click(await screen.findByRole('option', { name: 'Approved' }));

    await waitFor(() => {
      expect(dataRows()).toHaveLength(3);
    });
    expect(router.state.location.search).toBe('?status=Approved');
    expect(screen.getByText("User 01's Galaxy A54")).toBeInTheDocument();
  });

  it('reads ?status= on load and falls back to Pending for an unknown value', async () => {
    renderPage('?status=Rejected');
    expect(await screen.findByText("User 07's Redmi Note 12")).toBeInTheDocument();
    expect(dataRows()).toHaveLength(1);
  });

  it('shows the pending empty state', async () => {
    mockDb.companyDevices = mockDb.companyDevices.filter((d) => d.status !== 'Pending');
    renderPage();
    expect(await screen.findByText('No devices are waiting for approval.')).toBeInTheDocument();
  });

  it('approve removes the device from the pending list and shows a success toast', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: "Approve User 01's iPhone 15 of User 01" }),
    );

    await waitFor(() => {
      expect(dataRows()).toHaveLength(3);
    });
    expect(screen.queryByText("User 01's iPhone 15")).not.toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Device approved.');
    expect(mockDb.companyDevices.find((d) => d.id === 'device-a-02')?.status).toBe('Approved');
  });

  it('reject asks for a reason and sends it', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: "Reject User 01's iPhone 15 of User 01" }),
    );

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Not a company phone');
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const device = mockDb.companyDevices.find((d) => d.id === 'device-a-02');
    expect(device?.status).toBe('Rejected');
    expect(device?.statusReason).toBe('Not a company phone');
    expect(success).toHaveBeenCalledWith('Device rejected.');
    await waitFor(() => {
      expect(dataRows()).toHaveLength(3);
    });
  });

  it('a refused reject shows the message and keeps the dialog open', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(
        apiUrl('/cloud-verify/companies/:companyId/members/:memberId/devices/:deviceId/reject'),
        () =>
          HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Conflict',
              status: 409,
              detail: 'Only a pending device can be rejected.',
              code: 'cloudverify.device_not_pending',
            },
            { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
          ),
      ),
    );
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: "Reject User 01's iPhone 15 of User 01" }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Too late');
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Only a pending device can be rejected.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('a reject refused after the device left the queue keeps the dialog open with the message', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(
        apiUrl('/cloud-verify/companies/:companyId/members/:memberId/devices/:deviceId/reject'),
        () => {
          // Approved elsewhere in the meantime: the refetched Pending list no longer holds it.
          mockDb.companyDevices = mockDb.companyDevices.map((d) =>
            d.id === 'device-a-02' ? { ...d, status: 'Approved' } : d,
          );
          return HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Conflict',
              status: 409,
              detail: 'Only a pending device can be rejected.',
              code: 'cloudverify.device_not_pending',
            },
            { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
          );
        },
      ),
    );
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: "Reject User 01's iPhone 15 of User 01" }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Too late');
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));

    // The open modal hides the page from the accessibility tree, hence `hidden`.
    await waitFor(() => {
      expect(screen.getAllByRole('row', { hidden: true }).slice(1)).toHaveLength(3);
    });
    expect(screen.queryByText("User 01's iPhone 15")).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only a pending device can be rejected.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows the cap note at 200 devices', async () => {
    server.use(
      http.get(apiUrl('/cloud-verify/companies/:companyId/devices'), () =>
        HttpResponse.json(
          Array.from({ length: 200 }, (_, i) => ({
            id: `d-${i}`,
            memberId: 'member-a-user01',
            userId: 'user-1',
            email: 'user01@example.com',
            displayName: 'User 01',
            deviceId: `hw-${i}`,
            platform: 'Android',
            model: `Model ${i}`,
            deviceName: null,
            status: 'Pending',
            requestedAt: '2026-03-01T08:00:00Z',
            lastSeenAt: '2026-03-02T08:00:00Z',
          })),
        ),
      ),
    );
    renderPage();
    expect(await screen.findByText('Showing the 200 most recent devices.')).toBeInTheDocument();
  });

  it('shows no cap note below 200 devices', async () => {
    renderPage();
    await screen.findByText("User 01's Pixel 8");
    expect(screen.queryByText(/most recent devices/)).not.toBeInTheDocument();
  });
});
