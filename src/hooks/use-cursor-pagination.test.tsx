import { describe, expect, it } from 'vitest';

import { act, renderHook } from '@/test/render';

import { useCursorPagination } from './use-cursor-pagination';

describe('useCursorPagination', () => {
  it('reads pageSize and cursor from the URL', () => {
    const { result } = renderHook(() => useCursorPagination(), {
      route: '/items?pageSize=20&cursor=abc&sort=-createdAt',
    });
    expect(result.current.params).toEqual({
      pageSize: 20,
      cursor: 'abc',
      sort: '-createdAt',
      includeTotalCount: true,
    });
  });

  it('uses the default page size and sort, and omits an absent cursor', () => {
    const { result } = renderHook(() => useCursorPagination({ defaultSort: 'name' }), {
      route: '/items',
    });
    expect(result.current.params).toEqual({
      pageSize: 10,
      sort: 'name',
      includeTotalCount: true,
    });
    expect('cursor' in result.current.params).toBe(false);
  });

  it('keeps params referentially stable between renders', () => {
    const { result, rerender } = renderHook(() => useCursorPagination(), { route: '/items' });
    const first = result.current.params;
    rerender();
    expect(result.current.params).toBe(first);
  });

  it('goTo sets cursor and pushes history', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), { route: '/items' });
    await act(() => {
      result.current.goTo('next-1');
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?cursor=next-1');
    await act(() => router.navigate(-1));
    expect(router.state.location.search).toBe('');
  });

  it('goTo(null) clears the cursor', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), {
      route: '/items?cursor=abc',
    });
    await act(() => {
      result.current.goTo(null);
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('');
  });

  it('setPageSize clears cursor', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), {
      route: '/items?cursor=abc',
    });
    await act(() => {
      result.current.setPageSize(50);
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?pageSize=50');
  });

  it('setSort clears cursor', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), {
      route: '/items?cursor=abc',
    });
    await act(() => {
      result.current.setSort('-createdAt');
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?sort=-createdAt');
    await act(() => {
      result.current.setSort(undefined);
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('');
  });

  it('reset clears the cursor and keeps the rest', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), {
      route: '/items?cursor=abc&pageSize=20',
    });
    await act(() => {
      result.current.reset();
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?pageSize=20');
  });

  it('an invalid pageSize falls back to the default', () => {
    const { result } = renderHook(() => useCursorPagination(), { route: '/items?pageSize=7' });
    expect(result.current.params.pageSize).toBe(10);
  });

  it('round-trips a cursor with reserved characters', async () => {
    const cursor = 'a+b/c==';
    const { result, router } = renderHook(() => useCursorPagination(), { route: '/items' });
    await act(() => {
      result.current.goTo(cursor);
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?cursor=a%2Bb%2Fc%3D%3D');
    expect(result.current.params.cursor).toBe(cursor);
  });

  it('keeps params identity when an unrelated URL param changes', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), { route: '/items' });
    const first = result.current.params;
    await act(() => router.navigate('/items?q=ada'));
    expect(result.current.params).toBe(first);
  });

  it('reset and setSort drop a stale cursor but keep pageSize and sort', async () => {
    const { result, router } = renderHook(() => useCursorPagination(), {
      route: '/items?cursor=abc&pageSize=20&sort=name',
    });
    await act(() => {
      result.current.reset();
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?pageSize=20&sort=name');
    await act(() => router.navigate('/items?cursor=abc&pageSize=20&sort=name'));
    await act(() => {
      result.current.setSort('-createdAt');
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?pageSize=20&sort=-createdAt');
  });

  it('clear drops the cursor and the sort and keeps the page size', async () => {
    const { result, router } = renderHook(() => useCursorPagination({ defaultSort: 'name' }), {
      route: '/items?cursor=abc&pageSize=20&sort=-createdAt',
    });
    await act(() => {
      result.current.clear();
      return Promise.resolve();
    });
    expect(router.state.location.search).toBe('?pageSize=20');
    expect(result.current.params.sort).toBe('name');
  });
});
