import { useState } from 'react';

/**
 * The ids of the rows a list has open. Kept in component state, not in the query, so opening or closing a
 * row neither refetches nor changes any other row.
 */
export function useExpandedRows() {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  return { expanded, toggle };
}
