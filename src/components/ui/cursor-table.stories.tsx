import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';

import type { CursorPage } from '@/core/api';
import { useCursorPagination } from '@/hooks/use-cursor-pagination';

import { CursorTable } from './cursor-table';
import { createDataTableColumnHelper } from './data-table';

interface Row {
  id: string;
  name: string;
  quantity: number;
}

const ALL_ROWS: Row[] = Array.from({ length: 47 }, (_, index) => ({
  id: String(index + 1),
  name: `Sample row ${String(index + 1).padStart(2, '0')}`,
  quantity: (index * 7) % 50,
}));

const column = createDataTableColumnHelper<Row>();
const columns = column.columns([
  column.accessor('name', { header: 'Name' }),
  column.accessor('quantity', { header: 'Quantity' }),
]);

/** Simulates the API: the cursor is the offset of the first row of the page. */
function pageAt(offset: number, pageSize: number, rows: Row[]): CursorPage<Row> {
  return {
    items: rows.slice(offset, offset + pageSize),
    pageSize,
    nextCursor: offset + pageSize < rows.length ? String(offset + pageSize) : null,
    previousCursor: offset > 0 ? String(Math.max(offset - pageSize, 0)) : null,
    totalCount: rows.length,
  };
}

function CursorTableDemo() {
  const pagination = useCursorPagination();
  const { cursor, pageSize } = pagination.params;
  const page = useMemo(() => pageAt(Number(cursor ?? 0), pageSize, ALL_ROWS), [cursor, pageSize]);
  return <CursorTable label="Sample rows" columns={columns} page={page} pagination={pagination} />;
}

const meta = {
  title: 'UI/CursorTable',
  parameters: { layout: 'padded' },
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Paged: Story = { render: () => <CursorTableDemo /> };

const noop = () => undefined;
const staticPagination = {
  params: { pageSize: 10, includeTotalCount: true },
  goTo: noop,
  setPageSize: noop,
  setSort: noop,
  reset: noop,
  clear: noop,
} as const;

export const Fetching: Story = {
  render: () => (
    <CursorTable
      label="Sample rows"
      columns={columns}
      page={pageAt(10, 10, ALL_ROWS)}
      pagination={staticPagination}
      isFetching
    />
  ),
};
export const Loading: Story = {
  render: () => (
    <CursorTable
      label="Sample rows"
      columns={columns}
      page={undefined}
      pagination={staticPagination}
    />
  ),
};
export const Empty: Story = {
  render: () => (
    <CursorTable
      label="Sample rows"
      columns={columns}
      page={pageAt(0, 10, [])}
      pagination={staticPagination}
    />
  ),
};
