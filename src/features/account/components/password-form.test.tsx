import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import { DEMO_MFA_CODE } from '@/mocks/fixtures/users';
import { render, screen, waitFor, within } from '@/test/render';

import { PasswordForm } from './password-form';

async function fill(current: string, next: string, confirm: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('password form', () => {
  it('password wrong current shows the field error', async () => {
    render(<PasswordForm />, { auth: 'staff' });
    await fill('not-the-password', 'newpassword1', 'newpassword1');

    expect(await screen.findByText('The current password is wrong.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toBeInvalid();
  });

  it('password success resets the form', async () => {
    const success = vi.spyOn(notify, 'success');
    render(<PasswordForm />, { auth: 'staff' });
    await fill('demo1234', 'newpassword1', 'newpassword1');

    await waitFor(() => {
      expect(success).toHaveBeenCalledWith('Password changed.');
    });
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(screen.getByLabelText('Confirm new password')).toHaveValue('');
  });

  it('password mismatch blocks the request', async () => {
    render(<PasswordForm />, { auth: 'staff' });
    await fill('demo1234', 'newpassword1', 'different123');

    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument();
    expect(screen.queryByText('Password changed.')).not.toBeInTheDocument();
  });

  describe('an account with two-step verification steps up first', () => {
    it('changes the password after a step-up with a code', async () => {
      const success = vi.spyOn(notify, 'success');
      render(<PasswordForm />, { auth: 'superadmin' });
      await fill('demo1234', 'newpassword1', 'newpassword1');

      const user = userEvent.setup();
      const dialog = await screen.findByRole('dialog', { name: "Confirm it's you" });
      await user.click(within(dialog).getByRole('radio', { name: 'Authenticator code' }));
      await user.type(
        within(dialog).getByLabelText('6-digit code from your authenticator app'),
        DEMO_MFA_CODE,
      );
      await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

      await waitFor(() => {
        expect(success).toHaveBeenCalledWith('Password changed.');
      });
    });

    it('a cancelled step-up shows no error and keeps what was typed', async () => {
      const toast = vi.spyOn(notify, 'error');
      render(<PasswordForm />, { auth: 'superadmin' });
      await fill('demo1234', 'newpassword1', 'newpassword1');

      const user = userEvent.setup();
      const dialog = await screen.findByRole('dialog', { name: "Confirm it's you" });
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Change password' })).toBeEnabled();
      });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Current password')).toHaveValue('demo1234');
      expect(screen.getByLabelText('New password')).toHaveValue('newpassword1');
      expect(screen.getByLabelText('Confirm new password')).toHaveValue('newpassword1');
      expect(toast).not.toHaveBeenCalled();
    });
  });
});
