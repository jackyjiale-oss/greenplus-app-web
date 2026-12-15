import { describe, expect, it } from 'vitest';

import { toCursorPage } from './cursor-page';

describe('toCursorPage', () => {
  it('coerces numeric strings and defaults the cursors to null', () => {
    expect(toCursorPage({ items: [1], pageSize: '20', totalCount: '41' })).toEqual({
      items: [1],
      pageSize: 20,
      totalCount: 41,
      nextCursor: null,
      previousCursor: null,
    });
  });

  it('keeps cursors and a null total', () => {
    expect(
      toCursorPage({
        items: [],
        pageSize: 5,
        nextCursor: 'n',
        previousCursor: 'p',
        totalCount: null,
      }),
    ).toMatchObject({ nextCursor: 'n', previousCursor: 'p', totalCount: null });
  });
});
