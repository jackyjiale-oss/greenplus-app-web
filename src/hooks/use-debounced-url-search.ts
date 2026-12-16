import { useEffect, useEffectEvent, useState } from 'react';

import { useDebounce } from './use-debounce';

/**
 * The text of a search box whose value lives in the URL. Typing is committed through `onCommit` (trimmed)
 * `delayMs` after it stops, so the URL and the query follow without a request per keystroke. When the URL
 * changes from outside the box (Back, Forward, a link), the box takes the new value; a value the box committed
 * itself leaves what is typed alone. Returns the text to show and its setter.
 */
export function useDebouncedUrlSearch(
  urlValue: string | undefined,
  onCommit: (value: string) => void,
  delayMs = 300,
) {
  const current = urlValue ?? '';
  const [typed, setTyped] = useState(current);

  // Follow the URL when it moved for any reason other than our own commit (adjusting state while rendering).
  const [seen, setSeen] = useState(current);
  if (seen !== current) {
    setSeen(current);
    if (typed.trim() !== current) setTyped(current);
  }

  const debounced = useDebounce(typed.trim(), delayMs);
  const commit = useEffectEvent((next: string) => {
    if (next !== current) onCommit(next);
  });
  useEffect(() => {
    commit(debounced);
  }, [debounced]);

  return [typed, setTyped] as const;
}
