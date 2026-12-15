import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import { render, screen, waitFor } from '@/test/render';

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
});
