import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { render, screen } from '@/test/render';

import type { CompanyDevice } from '../types';
import { DeviceActions } from './device-actions';

const device = (status: CompanyDevice['status']): CompanyDevice => ({
  id: 'd1',
  memberId: 'm1',
  userId: 'u1',
  email: 'user01@example.com',
  displayName: 'User 01',
  deviceId: 'hw1',
  platform: 'iOS',
  model: 'iPhone 15',
  deviceName: null,
  status,
  requestedAt: '2026-03-01T08:00:00Z',
  lastSeenAt: '2026-03-02T08:00:00Z',
});

const visibleLabels = async () => (await screen.findAllByRole('button')).map((b) => b.textContent);

describe('device actions', () => {
  it.each([
    ['Pending', ['Approve', 'Reject']],
    ['Approved', ['Disable']],
    ['Rejected', ['Approve']],
    ['Disabled', ['Enable', 'Approve']],
  ] as const)('a %s device offers %j', async (status, labels) => {
    render(<DeviceActions device={device(status)} companyId="company-a" />, {
      auth: 'companyadmin',
    });
    expect(await visibleLabels()).toEqual(labels);
  });

  it('names each button with its action, the device name and the member', async () => {
    render(
      <DeviceActions
        device={{ ...device('Pending'), deviceName: "User 01's phone" }}
        companyId="company-a"
      />,
      { auth: 'companyadmin' },
    );
    expect(
      await screen.findByRole('button', { name: "Approve User 01's phone of User 01" }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: "Reject User 01's phone of User 01" })).toBeVisible();
  });

  it('falls back to the model, the email and then Unknown member', async () => {
    const { unmount } = render(
      <DeviceActions device={{ ...device('Approved'), displayName: '' }} companyId="company-a" />,
      { auth: 'companyadmin' },
    );
    expect(
      await screen.findByRole('button', { name: 'Disable iPhone 15 of user01@example.com' }),
    ).toBeVisible();
    unmount();

    render(
      <DeviceActions
        device={{ ...device('Approved'), displayName: null, email: '', model: null }}
        companyId="company-a"
      />,
      { auth: 'companyadmin' },
    );
    expect(
      await screen.findByRole('button', { name: 'Disable hw1 of Unknown member' }),
    ).toBeVisible();
  });

  it('hands reject to onAsk when given, without a dialog of its own', async () => {
    const onAsk = vi.fn();
    const pending = device('Pending');
    render(<DeviceActions device={pending} companyId="company-a" onAsk={onAsk} />, {
      auth: 'companyadmin',
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Reject/ }));
    expect(onAsk).toHaveBeenCalledWith(pending, 'reject');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks for a reason itself without onAsk', async () => {
    render(<DeviceActions device={device('Approved')} companyId="company-a" />, {
      auth: 'companyadmin',
    });
    await userEvent.click(await screen.findByRole('button', { name: /^Disable/ }));
    expect(await screen.findByRole('dialog', { name: 'Disable this device?' })).toBeVisible();
  });
});
