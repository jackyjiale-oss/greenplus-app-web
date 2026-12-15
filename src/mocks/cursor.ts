export interface CursorPage<T> {
  items: T[];
  pageSize: number;
  nextCursor: string | null;
  previousCursor: string | null;
  totalCount: number | null;
}

const DEFAULT_PAGE_SIZE = 20;

const encode = (offset: number): string => btoa(String(offset));

function decode(cursor: string | null): number {
  if (!cursor) return 0;
  try {
    const offset = Number.parseInt(atob(cursor), 10);
    return Number.isFinite(offset) && offset > 0 ? offset : 0;
  } catch {
    return 0;
  }
}

/** Pages `all` like the API: an opaque cursor (the base64 of the offset), `pageSize`, `includeTotalCount`. */
export function cursorPage<T>(all: T[], url: URL): CursorPage<T> {
  const requested = Number.parseInt(url.searchParams.get('pageSize') ?? '', 10);
  const pageSize = requested > 0 ? requested : DEFAULT_PAGE_SIZE;
  const offset = decode(url.searchParams.get('cursor'));
  const end = offset + pageSize;
  return {
    items: all.slice(offset, end),
    pageSize,
    nextCursor: end < all.length ? encode(end) : null,
    previousCursor: offset > 0 ? encode(Math.max(0, offset - pageSize)) : null,
    totalCount: url.searchParams.get('includeTotalCount') === 'true' ? all.length : null,
  };
}
