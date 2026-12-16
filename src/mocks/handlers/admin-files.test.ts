import { describe, expect, it } from 'vitest';

import type {
  AdminFileListItemResponse,
  CursorPageOfAdminFileListItemResponse,
} from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { MOCK_USER_IDS, type MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

const call = (query = '', key: MockUserKey = 'superadmin') =>
  fetch(apiUrl(`/admin/files${query}`), {
    headers: { authorization: `Bearer ${signInMock(key).accessToken}` },
  });
const pageOf = async (query = '') =>
  (await (await call(query)).json()) as CursorPageOfAdminFileListItemResponse & {
    items: AdminFileListItemResponse[];
  };

describe('admin files mock handler', () => {
  it('lists 15 files newest first, a minute apart, over three kinds and three owners', async () => {
    const page = await pageOf('?pageSize=100');
    expect(page.items).toHaveLength(15);
    const times = page.items.map((f) => Date.parse(f.createdAt));
    expect(times.every((t, i) => i === 0 || times[i - 1]! - t === 60_000)).toBe(true);
    expect(new Set(page.items.map((f) => f.kind))).toEqual(new Set(['Image', 'Document', 'Video']));
    expect(new Set(page.items.map((f) => f.ownerUserId))).toEqual(
      new Set([MOCK_USER_IDS.superadmin, 'user-acme-01', 'user-acme-02']),
    );
    const images = page.items.filter((f) => f.kind === 'Image');
    expect(images.every((f) => f.width !== null && f.height !== null && f.hasThumbnail)).toBe(true);
    const others = page.items.filter((f) => f.kind !== 'Image');
    expect(others.every((f) => f.width === null && f.height === null)).toBe(true);
  });

  it('has 12 Available, 2 Scanning and 1 Quarantined', async () => {
    const all = (await pageOf('?pageSize=100')).items;
    const count = (status: string) => all.filter((f) => f.status === status).length;
    expect([count('Available'), count('Scanning'), count('Quarantined')]).toEqual([12, 2, 1]);
  });

  it('status=Quarantined returns one', async () => {
    const page = await pageOf('?status=Quarantined&includeTotalCount=true');
    expect(page.items).toHaveLength(1);
    expect(page.totalCount).toBe(1);
  });

  it('filters by owner and refuses an unknown status', async () => {
    const mine = await pageOf('?ownerUserId=user-acme-01&pageSize=100');
    expect(mine.items.length).toBeGreaterThan(0);
    expect(mine.items.every((f) => f.ownerUserId === 'user-acme-01')).toBe(true);
    expect((await call('?status=Nope')).status).toBe(400);
  });

  it('needs files.files.view', async () => {
    expect((await fetch(apiUrl('/admin/files'))).status).toBe(401);
    expect((await call('', 'staff')).status).toBe(403);
    expect((await call()).status).toBe(200);
  });
});
