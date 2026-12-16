import { delay, http, HttpResponse } from 'msw';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb } from '../db';
import type { MockDelivery } from '../fixtures/deliveries';
import { problem } from '../problem';
import { authorize, Errors, param } from './helpers';

const STATUSES: readonly string[] = ['Pending', 'Sent', 'DeadLettered', 'Expired'];
const CHANNELS: readonly string[] = ['Email', 'InApp'];

function listDeliveries(request: Request): Response {
  const session = authorize(request, 'notifications.delivery.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? '-createdAt';
  if (sort !== '-createdAt' && sort !== 'createdAt') {
    return problem(400, 'pagination.invalid_sort', `The sort '${sort}' is not supported.`);
  }
  const text = (name: string): string => (url.searchParams.get(name) ?? '').trim();
  const [status, channel, typeCode, recipientUserId] = [
    text('status'),
    text('channel'),
    text('typeCode'),
    text('recipientUserId'),
  ];
  const errors = new Errors();
  if (status && !STATUSES.includes(status)) errors.add('Status', `'${status}' is not a status.`);
  if (channel && !CHANNELS.includes(channel))
    errors.add('Channel', `'${channel}' is not a channel.`);
  if (typeCode.length > 100) errors.add('TypeCode', 'The type code is too long.');
  if (errors.response) return errors.response;

  const direction = sort.startsWith('-') ? -1 : 1;
  const items = mockDb.deliveries
    .filter((d) => !status || d.status === status)
    .filter((d) => !channel || d.channel === channel)
    .filter((d) => !typeCode || d.typeCode === typeCode)
    .filter((d) => !recipientUserId || d.recipientUserId === recipientUserId)
    .sort((a, b) => direction * (Date.parse(a.createdAt) - Date.parse(b.createdAt)))
    .map((d) => {
      const response: Partial<MockDelivery> = { ...d };
      delete response.expired;
      return response;
    });
  return HttpResponse.json(cursorPage(items, url));
}

function retryDelivery(request: Request, id: string): Response {
  const session = authorize(request, 'notifications.delivery.retry');
  if (session instanceof Response) return session;
  const delivery = mockDb.deliveries.find((d) => d.id === id);
  if (!delivery) {
    return problem(404, 'notifications.delivery_not_found', `The delivery '${id}' was not found.`);
  }
  if (delivery.status !== 'DeadLettered') {
    return problem(
      409,
      'notifications.delivery_not_retryable',
      'Only a dead-lettered delivery can be retried.',
    );
  }
  if (delivery.expired) {
    return problem(
      409,
      'notifications.delivery_expired',
      'This delivery has expired and can no longer be sent.',
    );
  }
  delivery.status = 'Pending';
  delivery.attemptCount = 0;
  delivery.nextAttemptAt = new Date().toISOString();
  delivery.deadLetteredAt = null;
  return new HttpResponse(null, { status: 202 });
}

const base = '/admin/notifications/deliveries';

export const deliveriesHandlers = [
  http.get(apiUrl(base), async ({ request }) => {
    await delay();
    return listDeliveries(request);
  }),
  http.post(apiUrl(`${base}/:id/retry`), async ({ request, params }) => {
    await delay();
    return retryDelivery(request, param(params, 'id'));
  }),
];
