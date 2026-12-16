import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CursorPage } from '@/core/api';
import type { CursorPagination } from '@/hooks/use-cursor-pagination';
import { render, screen, waitFor } from '@/test/render';

import { CursorTable } from './cursor-table';
import { createDataTableColumnHelper } from './data-table';

interface Person {
  id: string;
  name: string;
}

const column = createDataTableColumnHelper<Person>();
const columns = column.columns([column.accessor('name', { header: 'Name' })]);

const makePage = (overrides: Partial<CursorPage<Person>> = {}): CursorPage<Person> => ({
  items: [
    { id: '1', name: 'Ada' },
    { id: '2', name: 'Grace' },
  ],
  pageSize: 10,
  nextCursor: 'next-1',
  previousCursor: 'prev-1',
  totalCount: 42,
  ...overrides,
});

const makePagination = (overrides: Partial<CursorPagination> = {}): CursorPagination => ({
  params: { pageSize: 10, includeTotalCount: true },
  goTo: vi.fn(),
  setPageSize: vi.fn(),
  setSort: vi.fn(),
  reset: vi.fn(),
  clear: vi.fn(),
  ...overrides,
});

describe('CursorTable', () => {
  it('renders the rows', () => {
    render(
      <CursorTable
        columns={columns}
        page={makePage()}
        pagination={makePagination()}
        label="People"
      />,
    );
    expect(screen.getByRole('cell', { name: 'Grace' })).toBeInTheDocument();
  });

  it('Next is disabled without nextCursor', () => {
    render(
      <CursorTable
        columns={columns}
        page={makePage({ nextCursor: null })}
        pagination={makePagination()}
        label="People"
      />,
    );
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled();
  });

  it('Previous is disabled without previousCursor', () => {
    render(
      <CursorTable
        columns={columns}
        page={makePage({ previousCursor: null })}
        pagination={makePagination()}
        label="People"
      />,
    );
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  });

  it('clicking Next calls goTo with nextCursor', async () => {
    const pagination = makePagination();
    const user = userEvent.setup();
    render(
      <CursorTable columns={columns} page={makePage()} pagination={pagination} label="People" />,
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(pagination.goTo).toHaveBeenCalledWith('next-1');
  });

  it('clicking Previous calls goTo with previousCursor', async () => {
    const pagination = makePagination();
    const user = userEvent.setup();
    render(
      <CursorTable columns={columns} page={makePage()} pagination={pagination} label="People" />,
    );
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(pagination.goTo).toHaveBeenCalledWith('prev-1');
  });

  it('shows the total', () => {
    render(
      <CursorTable
        columns={columns}
        page={makePage()}
        pagination={makePagination()}
        label="People"
      />,
    );
    expect(screen.getByText('42 total')).toBeInTheDocument();
  });

  it('hides the total when the API did not count', () => {
    render(
      <CursorTable
        columns={columns}
        page={makePage({ totalCount: null })}
        pagination={makePagination()}
        label="People"
      />,
    );
    expect(screen.queryByText(/total/)).not.toBeInTheDocument();
  });

  it('renders empty', () => {
    render(
      <CursorTable
        columns={columns}
        page={makePage({ items: [], nextCursor: null, previousCursor: null, totalCount: 0 })}
        pagination={makePagination()}
        label="People"
        empty={<p>No people</p>}
      />,
    );
    expect(screen.getByText('No people')).toBeInTheDocument();
  });

  it('shows the skeleton while there is no page yet', () => {
    render(
      <CursorTable
        columns={columns}
        page={undefined}
        pagination={makePagination()}
        label="People"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('marks the table busy while fetching and ignores pager clicks', async () => {
    const pagination = makePagination();
    const user = userEvent.setup();
    render(
      <CursorTable
        columns={columns}
        page={makePage()}
        pagination={pagination}
        label="People"
        isFetching
      />,
    );
    expect(screen.getByRole('region', { name: 'People' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Previous' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(pagination.goTo).not.toHaveBeenCalled();
  });

  it('changes the page size through the labelled select', async () => {
    const pagination = makePagination();
    const user = userEvent.setup();
    render(
      <CursorTable columns={columns} page={makePage()} pagination={pagination} label="People" />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Rows per page' }));
    await user.click(await screen.findByRole('option', { name: '20' }));
    expect(pagination.setPageSize).toHaveBeenCalledWith(20);
  });

  it('moves focus to the table region when the pressed button becomes disabled', async () => {
    const user = userEvent.setup();
    const pagination = makePagination();
    const { rerender } = render(
      <CursorTable columns={columns} page={makePage()} pagination={pagination} label="People" />,
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    rerender(
      <CursorTable
        columns={columns}
        page={makePage({ items: [{ id: '3', name: 'Alan' }], nextCursor: null })}
        pagination={pagination}
        label="People"
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'People' })).toHaveFocus();
    });
  });

  it('keeps focus on the pressed button while it stays enabled', async () => {
    const user = userEvent.setup();
    const pagination = makePagination();
    const { rerender } = render(
      <CursorTable columns={columns} page={makePage()} pagination={pagination} label="People" />,
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    rerender(
      <CursorTable
        columns={columns}
        page={makePage({ items: [{ id: '3', name: 'Alan' }], nextCursor: 'next-2' })}
        pagination={pagination}
        label="People"
      />,
    );
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });
});
