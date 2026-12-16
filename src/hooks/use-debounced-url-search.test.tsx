import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDebouncedUrlSearch } from './use-debounced-url-search';

describe('useDebouncedUrlSearch', () => {
  it('commits the trimmed text once typing has stopped', async () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDebouncedUrlSearch(undefined, onCommit, 20));
    act(() => {
      result.current[1]('acm ');
    });
    expect(onCommit).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(onCommit).toHaveBeenCalledWith('acm');
    });
    expect(result.current[0]).toBe('acm ');
  });

  it('takes a value the URL got from outside, and does not commit it back', async () => {
    const onCommit = vi.fn();
    const initialProps: { url?: string } = { url: 'acm' };
    const { result, rerender } = renderHook(
      ({ url }: { url?: string }) => useDebouncedUrlSearch(url, onCommit, 20),
      { initialProps },
    );
    expect(result.current[0]).toBe('acm');
    rerender({});
    expect(result.current[0]).toBe('');
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(onCommit).not.toHaveBeenCalled();

    act(() => {
      result.current[1]('acm');
    });
    await waitFor(() => {
      expect(onCommit).toHaveBeenCalledWith('acm');
    });
  });
});
