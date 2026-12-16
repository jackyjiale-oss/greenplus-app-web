import { describe, expect, it } from 'vitest';

import type { ServiceClientResponse, ServiceClientSecretResponse } from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

const base = '/admin/cloud-verify/service-clients';

function call(key: MockUserKey, path = '', method = 'GET', body?: unknown) {
  return fetch(apiUrl(`${base}${path}`), {
    method,
    headers: {
      authorization: `Bearer ${signInMock(key).accessToken}`,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const sa = (path?: string, method?: string, body?: unknown) =>
  call('superadmin', path, method, body);

const problemOf = async (response: Response) => (await response.json()) as { code?: string };

describe('service client mock handlers', () => {
  it('lists erp-backend (active) and report-worker (disabled)', async () => {
    const response = await sa();
    expect(response.status).toBe(200);
    const list = (await response.json()) as ServiceClientResponse[];
    expect(list.map((c) => [c.clientId, c.name, c.isActive])).toEqual([
      ['erp-backend', 'ERP backend', true],
      ['report-worker', 'Report worker', false],
    ]);
    expect(JSON.stringify(list)).not.toContain('secret"');
  });

  it('creating report-worker is 409 service_client_id_taken', async () => {
    const response = await sa('', 'POST', { clientId: 'report-worker', name: 'Again' });
    expect(response.status).toBe(409);
    expect((await problemOf(response)).code).toBe('cloudverify.service_client_id_taken');
  });

  it('creating answers a secret once and the mock never keeps it', async () => {
    const response = await sa('', 'POST', { clientId: 'new-one', name: 'New one' });
    expect(response.status).toBe(201);
    const answer = (await response.json()) as ServiceClientSecretResponse;
    expect(answer.clientId).toBe('new-one');
    expect(answer.secret.length).toBeGreaterThan(16);
    expect(JSON.stringify(mockDb)).not.toContain(answer.secret);
    const list = (await (await sa()).json()) as ServiceClientResponse[];
    expect(list.map((c) => c.clientId)).toContain('new-one');
  });

  it('rotating answers a different secret each time and moves secretRotatedAt', async () => {
    const [first] = mockDb.serviceClients;
    if (!first) throw new Error('fixture missing');
    const before = first.secretRotatedAt;
    const one = (await (
      await sa(`/${first.id}/rotate-secret`, 'POST')
    ).json()) as ServiceClientSecretResponse;
    const two = (await (
      await sa(`/${first.id}/rotate-secret`, 'POST')
    ).json()) as ServiceClientSecretResponse;
    expect(one.secret).not.toBe(two.secret);
    expect(JSON.stringify(mockDb)).not.toContain(one.secret);
    expect(JSON.stringify(mockDb)).not.toContain(two.secret);
    expect(first.secretRotatedAt).not.toBe(before);
  });

  it('disables and enables, and an unknown id is 404 service_client_not_found', async () => {
    const [first] = mockDb.serviceClients;
    if (!first) throw new Error('fixture missing');
    expect((await sa(`/${first.id}/disable`, 'POST')).status).toBe(204);
    expect(first.isActive).toBe(false);
    expect((await sa(`/${first.id}/enable`, 'POST')).status).toBe(204);
    expect(first.isActive).toBe(true);
    const missing = await sa('/nope/rotate-secret', 'POST');
    expect(missing.status).toBe(404);
    expect((await problemOf(missing)).code).toBe('cloudverify.service_client_not_found');
  });

  it('needs cloudverify.service_client.manage', async () => {
    expect((await call('staff')).status).toBe(403);
    expect((await call('staff', '', 'POST', { clientId: 'x', name: 'x' })).status).toBe(403);
  });

  it('refuses a missing client id or name with field errors', async () => {
    const response = await sa('', 'POST', { clientId: '', name: '' });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { errors: Record<string, string[]> };
    expect(Object.keys(body.errors).sort()).toEqual(['clientId', 'name']);
  });
});
