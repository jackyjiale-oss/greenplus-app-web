export interface CursorPage<T> {
  items: T[];
  pageSize: number;
  nextCursor: string | null;
  previousCursor: string | null;
  totalCount: number | null;
}

/** The API's page shape, in which 64-bit numbers may arrive as strings. */
export interface RawCursorPage<T> {
  items: T[];
  pageSize: number | string;
  nextCursor?: string | null;
  previousCursor?: string | null;
  totalCount?: number | string | null;
}

/** Coerces the numeric strings of a generated page model into a `CursorPage`. */
export function toCursorPage<T>(raw: RawCursorPage<T>): CursorPage<T> {
  return {
    items: raw.items,
    pageSize: Number(raw.pageSize),
    nextCursor: raw.nextCursor ?? null,
    previousCursor: raw.previousCursor ?? null,
    totalCount:
      raw.totalCount === null || raw.totalCount === undefined ? null : Number(raw.totalCount),
  };
}
