import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AppError, getErrorMessage } from '@/core/api';
import { act, render, screen, waitFor } from '@/test/render';

import { ReasonDialog } from './reason-dialog';

function setup(onConfirm: (reason: string) => Promise<void>) {
  const onOpenChange = vi.fn();
  render(
    <ReasonDialog
      open
      onOpenChange={onOpenChange}
      title="Disable company"
      description="Say why."
      confirmLabel="Disable"
      onConfirm={onConfirm}
    />,
  );
  return { onOpenChange, user: userEvent.setup() };
}

describe('ReasonDialog', () => {
  it('requires a reason and does not confirm without one', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { user } = setup(onConfirm);
    await user.type(screen.getByLabelText('Reason'), '   ');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    expect(await screen.findByText('This field is required')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('limits the reason to 500 characters', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { user } = setup(onConfirm);
    await user.click(screen.getByLabelText('Reason'));
    await user.paste('a'.repeat(501));
    expect(screen.getByText('501 / 500 characters')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    expect(await screen.findByText('Use at most 500 characters')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms with the trimmed reason and closes on success', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { user, onOpenChange } = setup(onConfirm);
    await user.type(screen.getByLabelText('Reason'), '  Unpaid  ');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(onConfirm).toHaveBeenCalledWith('Unpaid');
  });

  it('keeps open and shows the error on a rejection', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValue(new AppError({ code: 'x.y', message: 'tech', status: 500 }));
    const { user, onOpenChange } = setup(onConfirm);
    await user.type(screen.getByLabelText('Reason'), 'Because');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      getErrorMessage(new AppError({ code: 'x.y', message: 'tech', status: 500 })),
    );
    expect(alert.textContent).not.toBe('tech');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByLabelText('Reason')).toHaveValue('Because');
  });

  it('keeps open with no error and the reason kept when the step-up was cancelled', async () => {
    const onConfirm = vi.fn().mockRejectedValue(
      new AppError({
        code: 'auth.step_up_required',
        message: 'Confirm your identity to continue.',
        status: 403,
        stepUpCancelled: true,
      }),
    );
    const { user, onOpenChange } = setup(onConfirm);
    await user.type(screen.getByLabelText('Reason'), 'Because');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Disable' })).toBeEnabled();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByLabelText('Reason')).toHaveValue('Because');
  });

  it('Cancel and Escape close without confirming', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { user, onOpenChange } = setup(onConfirm);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    onOpenChange.mockClear();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('counts the trimmed length', async () => {
    const { user } = setup(vi.fn().mockResolvedValue(undefined));
    await user.click(screen.getByLabelText('Reason'));
    await user.paste(`  ${'a'.repeat(500)}  `);
    expect(screen.getByText('500 / 500 characters')).toBeInTheDocument();
  });

  describe('while pending', () => {
    function pending() {
      let resolve: () => void = () => undefined;
      const onConfirm = vi.fn(
        () =>
          new Promise<void>((done) => {
            resolve = done;
          }),
      );
      return { onConfirm, finish: () => resolve() };
    }

    it('shows Working…, disables the buttons, ignores a second submit and Escape', async () => {
      const { onConfirm, finish } = pending();
      const { user, onOpenChange } = setup(onConfirm);
      await user.type(screen.getByLabelText('Reason'), 'Because');
      await user.click(screen.getByRole('button', { name: 'Disable' }));
      const working = await screen.findByRole('button', { name: 'Working…' });
      expect(working).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

      await user.type(screen.getByLabelText('Reason'), '{Enter}');
      await user.click(working);
      await user.keyboard('{Escape}');
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onOpenChange).not.toHaveBeenCalled();

      act(() => {
        finish();
      });
      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false);
      });
    });
  });

  it('resets the reason and the failure when reopened', async () => {
    const user = userEvent.setup();
    const onConfirm = vi
      .fn()
      .mockRejectedValue(new AppError({ code: 'x.y', message: 'tech', status: 500 }));
    const props = {
      onOpenChange: vi.fn(),
      title: 'Disable company',
      confirmLabel: 'Disable',
      onConfirm,
    };
    const { rerender } = render(<ReasonDialog open {...props} />);
    await user.type(screen.getByLabelText('Reason'), 'Because');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    await screen.findByRole('alert');

    rerender(<ReasonDialog open={false} {...props} />);
    rerender(<ReasonDialog open {...props} />);
    expect(await screen.findByLabelText('Reason')).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
