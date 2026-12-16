import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { notify } from '@/core/notify';
import { DEMO_MFA_CODE, DEMO_PASSWORD } from '@/mocks/fixtures/users';
import { render, screen, waitFor, within } from '@/test/render';

import { SecurityTab } from './security-tab';

const RECOVERY_CODE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

type User = ReturnType<typeof userEvent.setup>;

/**
 * Answers the step-up dialog the way a person does. An account without two-step verification confirms
 * with its password; one with it (superadmin) must use a code, as the API requires.
 */
async function answerStepUp(user: User, factor: 'password' | 'code' = 'password') {
  const dialog = await screen.findByRole('dialog', { name: "Confirm it's you" });
  if (factor === 'code') {
    await user.click(within(dialog).getByRole('radio', { name: 'Authenticator code' }));
    await user.type(
      within(dialog).getByLabelText('6-digit code from your authenticator app'),
      DEMO_MFA_CODE,
    );
  } else {
    await user.type(within(dialog).getByLabelText('Your password'), DEMO_PASSWORD);
  }
  await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: "Confirm it's you" })).not.toBeInTheDocument();
  });
}

/** Cancels the step-up dialog, then lets the held request settle. */
async function cancelStepUp(user: User) {
  const dialog = await screen.findByRole('dialog', { name: "Confirm it's you" });
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: "Confirm it's you" })).not.toBeInTheDocument();
  });
}

async function startSetup(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Set up authenticator app' }));
  await answerStepUp(user);
  return screen.findByRole('dialog', { name: 'Set up an authenticator app' });
}

describe('security tab', () => {
  it('lists the methods with their status', async () => {
    render(<SecurityTab />, { auth: 'superadmin' });
    expect(await screen.findByText('Authenticator app')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
  });

  it('setup steps up, shows the QR and confirms with a code, then shows recovery codes', async () => {
    const user = userEvent.setup();
    render(<SecurityTab />, { auth: 'staff' });

    const setup = await startSetup(user);
    expect(within(setup).getByRole('img', { name: /QR code/ })).toBeInTheDocument();
    expect(within(setup).getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();

    await user.type(within(setup).getByLabelText('6-digit code'), '123456');
    await user.click(within(setup).getByRole('button', { name: 'Verify and turn on' }));

    const recovery = await screen.findByRole('dialog', { name: 'Save your recovery codes' });
    const textarea = within(recovery).getByLabelText<HTMLTextAreaElement>('Recovery codes');
    const codes = textarea.value.split('\n');
    expect(codes).toHaveLength(10);
    codes.forEach((code) => {
      expect(code).toMatch(RECOVERY_CODE);
    });

    // Escape must not close it by accident; only the explicit button does.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Save your recovery codes' })).toBeInTheDocument();
    await user.click(within(recovery).getByRole('button', { name: "I've saved these codes" }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.queryByLabelText('Recovery codes')).not.toBeInTheDocument();

    // The list refreshed: the new method is there and confirmed.
    expect(await screen.findByText('Confirmed')).toBeInTheDocument();
  });

  it('wrong code shows the error and keeps the dialog', async () => {
    const user = userEvent.setup();
    render(<SecurityTab />, { auth: 'staff' });

    const setup = await startSetup(user);
    await user.type(within(setup).getByLabelText('6-digit code'), '000000');
    await user.click(within(setup).getByRole('button', { name: 'Verify and turn on' }));

    expect(await within(setup).findByText('The code is wrong.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Set up an authenticator app' })).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'Save your recovery codes' }),
    ).not.toBeInTheDocument();
  });

  it('an abandoned setup is listed as not confirmed and can be removed', async () => {
    const user = userEvent.setup();
    render(<SecurityTab />, { auth: 'staff' });

    const setup = await startSetup(user);
    await user.click(within(setup).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Not confirmed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Remove/ })).toBeInTheDocument();
  });

  it('remove asks for confirmation', async () => {
    const user = userEvent.setup();
    render(<SecurityTab />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: /^Remove/ }));
    const ask = await screen.findByRole('alertdialog');
    await user.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Authenticator app')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Remove/ }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Remove/ }),
    );
    await answerStepUp(user, 'code');
    expect(await screen.findByText('No authenticator app is set up.')).toBeInTheDocument();
  });

  it('regenerate asks for confirmation, then shows new recovery codes', async () => {
    const user = userEvent.setup();
    render(<SecurityTab />, { auth: 'superadmin' });

    await user.click(await screen.findByRole('button', { name: 'Regenerate recovery codes' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Regenerate' }),
    );
    await answerStepUp(user, 'code');
    const recovery = await screen.findByRole('dialog', { name: 'Save your recovery codes' });
    expect(within(recovery).getByLabelText('Recovery codes')).toBeInTheDocument();
  });

  describe('a cancelled step-up is silent', () => {
    it('setup: no toast, no setup dialog, and the tab unchanged', async () => {
      const toast = vi.spyOn(notify, 'error');
      const user = userEvent.setup();
      render(<SecurityTab />, { auth: 'staff' });

      await user.click(await screen.findByRole('button', { name: 'Set up authenticator app' }));
      await cancelStepUp(user);
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Set up authenticator app' })).toBeEnabled();
      });

      expect(screen.getByText('No authenticator app is set up.')).toBeInTheDocument();
      expect(
        screen.queryByRole('dialog', { name: 'Set up an authenticator app' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(toast).not.toHaveBeenCalled();
    });

    it('remove: no toast, and the method is still listed', async () => {
      const toast = vi.spyOn(notify, 'error');
      const user = userEvent.setup();
      render(<SecurityTab />, { auth: 'superadmin' });

      await user.click(await screen.findByRole('button', { name: /^Remove/ }));
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Remove/ }),
      );
      await cancelStepUp(user);
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^Remove/ })).toBeEnabled();
      });

      expect(screen.getByText('Authenticator app')).toBeInTheDocument();
      expect(screen.getByText('Confirmed')).toBeInTheDocument();
      expect(toast).not.toHaveBeenCalled();
    });

    it('regenerate: no toast, and no recovery codes', async () => {
      const toast = vi.spyOn(notify, 'error');
      const user = userEvent.setup();
      render(<SecurityTab />, { auth: 'superadmin' });

      await user.click(await screen.findByRole('button', { name: 'Regenerate recovery codes' }));
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Regenerate' }),
      );
      await cancelStepUp(user);
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Regenerate recovery codes' })).toBeEnabled();
      });

      expect(
        screen.queryByRole('dialog', { name: 'Save your recovery codes' }),
      ).not.toBeInTheDocument();
      expect(toast).not.toHaveBeenCalled();
    });
  });
});
