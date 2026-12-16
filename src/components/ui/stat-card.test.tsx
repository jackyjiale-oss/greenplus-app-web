import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { render, screen } from '@/test/render';

import { StatCard } from './stat-card';

describe('StatCard', () => {
  it('links when to is set', () => {
    render(<StatCard label="Companies" value={1234} to="/companies" />);
    const link = screen.getByRole('link', { name: /Companies/ });
    expect(link).toHaveAttribute('href', '/companies');
    expect(link).toHaveAccessibleName(/Companies/);
    expect(link).toHaveAccessibleName(/1,234/);
  });

  it('is not a link without to, and shows a string as is', () => {
    render(<StatCard label="Plan" value="Pro" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(screen.getByText('Plan')).toBeInTheDocument();
  });

  it('shows a skeleton while loading', () => {
    render(<StatCard label="Members" value={5} loading />);
    expect(screen.queryByText('5')).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
  });

  it('shows a dash and a retry button on error, and is then not a link', async () => {
    const onRetry = vi.fn();
    render(
      <StatCard label="Members" value={5} to="/m" error onRetry={onRetry} retryLabel="Try again" />,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again: Members' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('defaults the retry text and names the card in its accessible name', () => {
    render(<StatCard label="Members" value={5} error onRetry={vi.fn()} />);
    const retry = screen.getByRole('button', { name: 'Try again: Members' });
    expect(retry).toHaveTextContent(/^Try again$/);
  });
});
