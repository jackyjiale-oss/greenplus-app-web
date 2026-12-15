import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { StatusBadge } from './status-badge';

const tone = {
  active: 'success',
  pending: 'warning',
  disabled: 'danger',
  archived: 'neutral',
} as const;

describe('StatusBadge', () => {
  it.each([
    ['active', 'success'],
    ['pending', 'warning'],
    ['disabled', 'destructive'],
    ['archived', 'secondary'],
  ])('picks the tone variant for %s', (status, variant) => {
    render(<StatusBadge status={status} tone={tone} label="Label" />);
    expect(screen.getByText('Label')).toHaveAttribute('data-variant', variant);
  });

  it('falls back to neutral for an unknown status', () => {
    render(<StatusBadge status="mystery" tone={tone} label="Unknown" />);
    expect(screen.getByText('Unknown')).toHaveAttribute('data-variant', 'secondary');
  });

  it('ignores inherited object keys', () => {
    render(<StatusBadge status="constructor" tone={tone} label="Odd" />);
    expect(screen.getByText('Odd')).toHaveAttribute('data-variant', 'secondary');
  });
});
