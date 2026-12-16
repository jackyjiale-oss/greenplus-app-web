import { describe, expect, it } from 'vitest';

import { render, screen, within } from '@/test/render';

import { ChangesTable } from './changes-table';

describe('changes table', () => {
  it('shows each field with its before and after', () => {
    render(
      <ChangesTable
        changes={{
          Name: { old: 'Acme', new: 'Acme Sdn Bhd' },
          IsDeleted: { old: false, new: true },
          Email: { new: 'a@b.test' },
        }}
      />,
    );
    const rows = screen.getAllByRole('row').slice(1);
    expect(
      within(rows[0]!)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Name', 'Acme', 'Acme Sdn Bhd']);
    expect(
      within(rows[1]!)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['IsDeleted', 'false', 'true']);
    expect(
      within(rows[2]!)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Email', '—', 'a@b.test']);
  });

  it('a masked value shows as Hidden', () => {
    render(<ChangesTable changes={{ ConnectionStringEncrypted: { old: '****', new: '****' } }} />);
    const cells = within(screen.getAllByRole('row')[1]!).getAllByRole('cell');
    expect(cells[1]).toHaveTextContent('Hidden');
    expect(cells[2]).toHaveTextContent('Hidden');
    expect(screen.queryByText('****')).not.toBeInTheDocument();
  });
});
