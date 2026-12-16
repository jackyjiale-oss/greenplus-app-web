import { logger } from '@/core/logger';

/** The page size a picker asks for: the most the API gives. */
export const ALL_PAGE_SIZE = 100;

/**
 * Reads every page of a list: `fetchPage` gets the cursor (none for the first page) and returns the page's
 * items and its `nextCursor`. A cursor the API repeats would loop for ever and a stop there would hide
 * items, so it fails (and is logged) instead. `label` names the list in the message.
 */
export async function fetchAllPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor?: string | null }>,
  label: string,
): Promise<T[]> {
  const all: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchPage(cursor);
    all.push(...page.items);
    const next = page.nextCursor ?? undefined;
    if (!next) return all;
    if (seen.has(next)) {
      const error = new Error(`The ${label} list repeated a page cursor.`);
      logger.error(`${label} pager looped`, { error, cursor: next });
      throw error;
    }
    seen.add(next);
    cursor = next;
  }
}
