import { describe, expect, it } from 'vitest';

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

  it('names each button with its action, the device and the member', async () => {
    render(<DeviceActions device={device('Pending')} companyId="company-a" />, {
      auth: 'companyadmin',
    });
    expect(
      await screen.findByRole('button', { name: 'Approve iPhone 15 of User 01' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Reject iPhone 15 of User 01' })).toBeVisible();
  });
});
