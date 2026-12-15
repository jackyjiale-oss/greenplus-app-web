import { describe, expect, it } from 'vitest';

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
});
