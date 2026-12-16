import { describe, expect, it } from 'vitest';

import type { CursorPageOfDeliveryResponse, DeliveryResponse } from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import type { MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

const headers = (key: MockUserKey) => ({
  authorization: `Bearer ${signInMock(key).accessToken}`,
});
const list = (query = '', key: MockUserKey = 'superadmin') =>
  fetch(apiUrl(`/admin/notifications/deliveries${query}`), { headers: headers(key) });
const retry = (id: string, key: MockUserKey = 'superadmin') =>
  fetch(apiUrl(`/admin/notifications/deliveries/${id}/retry`), {
    method: 'POST',
    headers: headers(key),
  });
const pageOf = async (query = '') =>
  (await (await list(query)).json()) as CursorPageOfDeliveryResponse & {
    items: DeliveryResponse[];
  };

describe('deliveries mock handler', () => {
  it('lists 25 newest first, a minute apart, with masked emails and no destination in-app', async () => {
    const page = await pageOf('?pageSize=100');
    expect(page.items).toHaveLength(25);
    const times = page.items.map((d) => Date.parse(d.createdAt));
    expect(times.every((t, i) => i === 0 || times[i - 1]! - t === 60_000)).toBe(true);
    expect(page.items.map((d) => d.typeCode)).toEqual(
      expect.arrayContaining([
        'auth.email_confirmation',
        'auth.password_reset',
        'auth.new_sign_in',
      ]),
    );
    for (const d of page.items) {
      if (d.channel === 'Email') expect(d.destination).toBe('a****@example.com');
      else expect(d.destination).toBeNull();
      expect(d).not.toHaveProperty('expired');
    }
  });

  it('filters by status, channel, type code and recipient', async () => {
    expect((await pageOf('?status=DeadLettered')).items.map((d) => d.id)).toEqual([
      'delivery-dead-1',
      'delivery-dead-expired',
    ]);
    const inApp = await pageOf('?channel=InApp&pageSize=100');
    expect(inApp.items.every((d) => d.channel === 'InApp')).toBe(true);
    const type = await pageOf('?typeCode=auth.new_sign_in&pageSize=100');
    expect(type.items.length).toBeGreaterThan(0);
    expect(type.items.every((d) => d.typeCode === 'auth.new_sign_in')).toBe(true);
    const nobody = await pageOf('?recipientUserId=nobody');
    expect(nobody.items).toEqual([]);
    expect((await list('?status=Nope')).status).toBe(400);
  });

  it('retrying a dead letter queues it as Pending with no attempts', async () => {
    const response = await retry('delivery-dead-1');
    expect(response.status).toBe(202);
    const after = (await pageOf('?pageSize=100')).items.find((d) => d.id === 'delivery-dead-1');
    expect(after).toMatchObject({ status: 'Pending', attemptCount: 0 });
    expect(after?.nextAttemptAt).not.toBeNull();
  });

  it('retrying a sent delivery is 409 delivery_not_retryable', async () => {
    const sent = (await pageOf('?status=Sent')).items[0]!;
    const response = await retry(sent.id);
    expect(response.status).toBe(409);
    expect(((await response.json()) as { code: string }).code).toBe(
      'notifications.delivery_not_retryable',
    );
  });

  it('retrying the expired one is 409 delivery_expired, and an unknown one is 404', async () => {
    const expired = await retry('delivery-dead-expired');
    expect(expired.status).toBe(409);
    expect(((await expired.json()) as { code: string }).code).toBe(
      'notifications.delivery_expired',
    );
    expect((await retry('delivery-none')).status).toBe(404);
  });

  it('needs the view and retry permissions', async () => {
    expect((await fetch(apiUrl('/admin/notifications/deliveries'))).status).toBe(401);
    expect((await list('', 'user')).status).toBe(403);
    expect((await retry('delivery-dead-1', 'user')).status).toBe(403);
    expect((await list('', 'staff')).status).toBe(200);
  });
});
