import { QueryClient } from '@tanstack/react-query';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';

import { allRolesQueryOptions } from './roles';

const role = (name: string) => ({
  id: `role-${name}`,
  name,
  description: '',
  isSystem: false,
  permissionCount: 1,
  createdAt: '2026-01-01T00:00:00Z',
});

const page = (names: string[], nextCursor: string | null) =>
  HttpResponse.json({
    items: names.map(role),
    pageSize: 100,
    nextCursor,
    previousCursor: null,
    totalCount: null,
  });

const load = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } }).query(allRolesQueryOptions());

describe('allRolesQueryOptions', () => {
  it('reads one page', async () => {
    server.use(http.get(apiUrl('/admin/auth/roles'), () => page(['Zeta', 'Alpha'], null)));
    expect((await load()).map((r) => r.name)).toEqual(['Alpha', 'Zeta']);
  });

  it('follows the cursor through every page, then sorts by name', async () => {
    const cursors: (string | null)[] = [];
    server.use(
      http.get(apiUrl('/admin/auth/roles'), ({ request }) => {
        const url = new URL(request.url);
        const cursor = url.searchParams.get('cursor');
        cursors.push(cursor);
        expect(url.searchParams.get('pageSize')).toBe('100');
        if (!cursor) return page(['Mike', 'Bravo'], 'c1');
        if (cursor === 'c1') return page(['Zulu', 'Alpha'], 'c2');
        return page(['Hotel'], null);
      }),
    );
    expect((await load()).map((r) => r.name)).toEqual(['Alpha', 'Bravo', 'Hotel', 'Mike', 'Zulu']);
    expect(cursors).toEqual([null, 'c1', 'c2']);
  });

  it('fails, rather than return a short list, when a cursor repeats', async () => {
    let calls = 0;
    server.use(
      http.get(apiUrl('/admin/auth/roles'), () => {
        calls += 1;
        return page([`Role ${calls}`], 'same');
      }),
    );
    await expect(load()).rejects.toThrow('repeated a page cursor');
    expect(calls).toBe(2);
  });
});
