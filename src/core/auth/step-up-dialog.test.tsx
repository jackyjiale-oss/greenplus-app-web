import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { StepUpCancelledError } from '@/core/api';
import { DEMO_PASSWORD, type MockUserKey } from '@/mocks/fixtures/users';
import { render, screen, waitFor } from '@/test/render';

import { stepUpController } from './step-up-controller';
import { getAccessToken } from './token-store';

const TITLE = "Confirm it's you";
const RIGHT_CODE = '123456'; // what the mock API accepts
const CODE_LABEL = '6-digit code from your authenticator app';

/**
 * Mounts the provider (which renders the dialog), then opens a step-up the way the HTTP layer does. The
 * API takes a password only from an account without two-step verification (staff), and a code only from
 * one with it (superadmin).
 */
async function openStepUp(as: MockUserKey = 'staff') {
  render(<p>App</p>, { auth: as });
  await screen.findByText('App');
  const request = stepUpController.request();
  // A rejected request must not surface as unhandled when a test never awaits it.
  request.catch(() => undefined);
  const dialog = await screen.findByRole('dialog', { name: TITLE });
  return { request, dialog };
}

const confirm = () => screen.getByRole('button', { name: 'Confirm' });

describe('StepUpDialog', () => {
  it('opens and resolves after the right password', async () => {
    const user = userEvent.setup();
    const { request } = await openStepUp();
    const before = getAccessToken();

    await user.type(screen.getByLabelText('Your password'), DEMO_PASSWORD);
    await user.click(confirm());

    await expect(request).resolves.toBeUndefined();
    expect(getAccessToken()).not.toBe(before);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('resolves after a right authenticator code', async () => {
    const user = userEvent.setup();
    const { request } = await openStepUp('superadmin');

    await user.click(screen.getByRole('radio', { name: 'Authenticator code' }));
    await user.type(screen.getByLabelText(CODE_LABEL), RIGHT_CODE);
    await user.click(confirm());

    await expect(request).resolves.toBeUndefined();
  });

  it('shows the error and stays open on a wrong password', async () => {
    const user = userEvent.setup();
    const { request } = await openStepUp();
    const settled = vi.fn();
    void request.then(settled, settled);

    await user.type(screen.getByLabelText('Your password'), 'wrong');
    await user.click(confirm());

    expect(await screen.findByText('The current password is wrong.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: TITLE })).toBeInTheDocument();
    expect(stepUpController.isOpen()).toBe(true);
    expect(settled).not.toHaveBeenCalled();
  });

  it('shows the error of a wrong code', async () => {
    const user = userEvent.setup();
    await openStepUp('superadmin');

    await user.click(screen.getByRole('radio', { name: 'Authenticator code' }));
    await user.type(screen.getByLabelText(CODE_LABEL), '000000');
    await user.click(confirm());

    expect(await screen.findByText('The code is wrong.')).toBeInTheDocument();
    expect(stepUpController.isOpen()).toBe(true);
  });

  it('shows the refusal of a password from an account with two-step verification', async () => {
    const user = userEvent.setup();
    await openStepUp('superadmin');

    // Password stays the default method; the API says which one this account must use.
    await user.type(screen.getByLabelText('Your password'), DEMO_PASSWORD);
    await user.click(confirm());

    expect(
      await screen.findByText('This account must confirm with a verification code.'),
    ).toBeInTheDocument();
    expect(stepUpController.isOpen()).toBe(true);
  });

  it('requires the selected method to be filled, and a code to be 6 digits', async () => {
    const user = userEvent.setup();
    await openStepUp();

    await user.click(confirm());
    expect(await screen.findByText('This field is required')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Authenticator code' }));
    // Switching method clears the message.
    expect(screen.queryByText('This field is required')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(CODE_LABEL), '12345');
    await user.click(confirm());

    expect(await screen.findByText('Enter the 6-digit code.')).toBeInTheDocument();
    expect(stepUpController.isOpen()).toBe(true);
  });

  it('cancel rejects the request', async () => {
    const user = userEvent.setup();
    const { request } = await openStepUp();
    const rejection = expect(request).rejects.toBeInstanceOf(StepUpCancelledError);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await rejection;
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('Escape cancels the request', async () => {
    const user = userEvent.setup();
    const { request } = await openStepUp();
    const rejection = expect(request).rejects.toBeInstanceOf(StepUpCancelledError);

    await user.keyboard('{Escape}');

    await rejection;
    expect(stepUpController.isOpen()).toBe(false);
  });

  it('is labelled and focus moves into it', async () => {
    const { dialog } = await openStepUp();

    expect(screen.getByRole('dialog', { name: TITLE })).toBe(dialog);
    expect(dialog).toHaveAccessibleDescription(
      'For your security, confirm your identity to continue.',
    );
    await waitFor(() => {
      expect(screen.getByLabelText('Your password')).toHaveFocus();
    });
  });

  it('starts empty, with Password selected, the next time', async () => {
    const user = userEvent.setup();
    await openStepUp();
    await user.click(screen.getByRole('radio', { name: 'Recovery code' }));
    await user.type(screen.getByLabelText('One of your recovery codes'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const next = stepUpController.request();
    next.catch(() => undefined);

    expect(await screen.findByRole('radio', { name: 'Password' })).toBeChecked();
    expect(screen.getByLabelText('Your password')).toHaveValue('');
    stepUpController.cancel();
  });
});
