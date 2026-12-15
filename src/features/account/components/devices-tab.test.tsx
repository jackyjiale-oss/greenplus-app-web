import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { localStore, STORAGE_KEYS } from '@/core/storage';
import { mockDb } from '@/mocks/db';
import { render, screen, waitFor, within } from '@/test/render';

import { DevicesTab } from './devices-tab';

describe('devices tab', () => {
  it('lists the trusted devices', async () => {
    render(<DevicesTab />, { auth: 'superadmin' });

    expect(await screen.findByText('Chrome on Windows')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Trusted devices' })).toBeInTheDocument();
  });

  it('shows an empty state when the user has no trusted device', async () => {
    render(<DevicesTab />, { auth: 'staff' });
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
  });

  it('forgetting a device clears the stored trusted-device token', async () => {
    const user = userEvent.setup();
    localStore.set(STORAGE_KEYS.trustedDevice, 'trusted.user-superadmin');
    render(<DevicesTab />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: 'Forget Chrome on Windows' }));
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText(/ask for a code/)).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'Forget device' }));

    await waitFor(() => {
      expect(screen.queryByText('Chrome on Windows')).not.toBeInTheDocument();
    });
    expect(mockDb.trustedDevices).toHaveLength(0);
    expect(localStore.get(STORAGE_KEYS.trustedDevice)).toBeNull();
  });

  it('cancelling keeps the device and the token', async () => {
    const user = userEvent.setup();
    localStore.set(STORAGE_KEYS.trustedDevice, 'trusted.user-superadmin');
    render(<DevicesTab />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: 'Forget Chrome on Windows' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Chrome on Windows')).toBeInTheDocument();
    expect(localStore.get(STORAGE_KEYS.trustedDevice)).toBe('trusted.user-superadmin');
  });
});
