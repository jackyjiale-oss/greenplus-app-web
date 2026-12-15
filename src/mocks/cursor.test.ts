import { describe, expect, it } from 'vitest';

import { cursorPage } from './cursor';

const all = Array.from({ length: 45 }, (_, i) => i);
const url = (query = '') => new URL(`http://localhost/x${query}`);

describe('cursorPage', () => {
  it('defaults pageSize to 20 and omits totalCount', () => {
    const page = cursorPage(all, url());
    expect(page.items).toHaveLength(20);
    expect(page.pageSize).toBe(20);
    expect(page.totalCount).toBeNull();
    expect(page.previousCursor).toBeNull();
  });

  it('round-trips cursors across pages, with previousCursor on page 2', () => {
    const first = cursorPage(all, url('?pageSize=20'));
    const second = cursorPage(all, url(`?pageSize=20&cursor=${first.nextCursor}`));
    expect(second.items[0]).toBe(20);
    expect(second.previousCursor).not.toBeNull();
    const back = cursorPage(all, url(`?pageSize=20&cursor=${second.previousCursor}`));
    expect(back.items).toEqual(first.items);
    const third = cursorPage(all, url(`?pageSize=20&cursor=${second.nextCursor}`));
    expect(third.items).toHaveLength(5);
    expect(third.nextCursor).toBeNull();
  });

  it('returns totalCount only when includeTotalCount=true', () => {
    expect(cursorPage(all, url('?includeTotalCount=true')).totalCount).toBe(45);
    expect(cursorPage(all, url('?includeTotalCount=false')).totalCount).toBeNull();
  });

  it('falls back to the first page for a garbage cursor', () => {
    expect(cursorPage(all, url('?cursor=%25%25not-base64')).items[0]).toBe(0);
    expect(cursorPage(all, url('?cursor=bm9wZQ')).items[0]).toBe(0);
  });
});
