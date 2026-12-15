import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { DetailList } from './detail-list';

describe('DetailList', () => {
  it('renders terms and an em dash for empty', () => {
    render(
      <DetailList
        items={[
          { label: 'Name', value: 'Acme' },
          { label: 'Phone', value: null },
          { label: 'Fax', value: undefined },
          { label: 'Note', value: '' },
          { label: 'Seats', value: 0 },
        ]}
      />,
    );
    expect(screen.getAllByRole('term')).toHaveLength(5);
    expect(screen.getByText('Name').tagName).toBe('DT');
    expect(screen.getByText('Acme').tagName).toBe('DD');
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
