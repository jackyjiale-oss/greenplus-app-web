import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { render, screen } from '@/test/render';

import { SecretRevealOnce } from './secret-reveal-once';

describe('SecretRevealOnce', () => {
  it('copies and warns', async () => {
    const user = userEvent.setup();
    render(<SecretRevealOnce label="Client secret" secret="s3cr3t-value" />);
    expect(screen.getByLabelText('Client secret')).toHaveValue('s3cr3t-value');
    expect(screen.getByText("Copy it now. It won't be shown again.")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy Client secret' }));
    expect(await navigator.clipboard.readText()).toBe('s3cr3t-value');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
  });

  it('shows one line per item and copies them joined with newlines', async () => {
    const user = userEvent.setup();
    render(<SecretRevealOnce label="Recovery codes" secret={['aaaa-1111', 'bbbb-2222']} />);
    expect(screen.getByLabelText('Recovery codes')).toHaveValue('aaaa-1111\nbbbb-2222');
    await user.click(screen.getByRole('button', { name: 'Copy Recovery codes' }));
    expect(await navigator.clipboard.readText()).toBe('aaaa-1111\nbbbb-2222');
  });

  it('is a focusable read-only textarea', async () => {
    const user = userEvent.setup();
    render(<SecretRevealOnce label="Client secret" secret="abc" />);
    const box = screen.getByLabelText('Client secret');
    expect(box.tagName).toBe('TEXTAREA');
    expect(box).toHaveAttribute('readonly');
    await user.tab();
    expect(box).toHaveFocus();
  });

  it('tells the user when copying fails', async () => {
    const user = userEvent.setup();
    render(<SecretRevealOnce label="Client secret" secret="abc" />);
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Copy Client secret' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't copy. Select the text and copy it yourself.",
    );
    expect(screen.queryByText('Copied')).not.toBeInTheDocument();
  });
});
