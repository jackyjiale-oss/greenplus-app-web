import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { render, screen } from '@/test/render';

import { ListErrorState } from './list-error-state';

describe('ListErrorState', () => {
  it('shows the error with Try again and Back to the first page', () => {
    render(<ListErrorState error={undefined} onRetry={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to the first page' })).toBeInTheDocument();
  });

  it('Try again calls onRetry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onClear = vi.fn();
    render(<ListErrorState error={undefined} onRetry={onRetry} onClear={onClear} />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onClear).not.toHaveBeenCalled();
  });

  it('back to the first page calls onClear', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onClear = vi.fn();
    render(<ListErrorState error={undefined} onRetry={onRetry} onClear={onClear} />);
    await user.click(screen.getByRole('button', { name: 'Back to the first page' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });
});
