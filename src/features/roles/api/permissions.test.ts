import { QueryClient } from '@tanstack/react-query';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';

import { allPermissionsQueryOptions } from './permissions';

const permission = (code: string) => ({
  id: `perm-${code}`,
  code,
  module: 'auth',
  name: code,
  description: '',
  isDeprecated: false,
});

const page = (codes: string[], nextCursor: string | null) =>
  HttpResponse.json({
    items: codes.map(permission),
    pageSize: 100,
    nextCursor,
    previousCursor: null,
    totalCount: null,
  });

const load = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } }).query(
    allPermissionsQueryOptions(),
  );

describe('allPermissionsQueryOptions', () => {
  it('follows the cursor and asks without deprecated permissions', async () => {
    const seen: URL[] = [];
    server.use(
      http.get(apiUrl('/admin/auth/permissions'), ({ request }) => {
        const url = new URL(request.url);
        seen.push(url);
        return url.searchParams.get('cursor') ? page(['b'], null) : page(['a'], 'next');
      }),
    );
    expect((await load()).map((p) => p.code)).toEqual(['a', 'b']);
    expect(seen.map((u) => u.searchParams.get('includeDeprecated'))).toEqual(['false', 'false']);
    expect(seen.map((u) => u.searchParams.get('pageSize'))).toEqual(['100', '100']);
  });

  it('fails when the API repeats a cursor', async () => {
    server.use(http.get(apiUrl('/admin/auth/permissions'), () => page(['a'], 'same')));
    await expect(load()).rejects.toThrow('repeated a page cursor');
  });
});
