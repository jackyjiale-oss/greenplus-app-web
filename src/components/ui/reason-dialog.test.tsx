import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '@/core/api';
import { render, screen, waitFor } from '@/test/render';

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
    expect(await screen.findByRole('alert')).toBeInTheDocument();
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
});
