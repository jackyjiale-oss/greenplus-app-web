import { delay, http, HttpResponse } from 'msw';

import type { ServiceClientSecretResponse } from '@/api/generated/model';

import { apiUrl } from '../api-url';
import { mockDb } from '../db';
import type { MockServiceClient } from '../fixtures/service-clients';
import { problem } from '../problem';
import { authorize, Errors, noContent, param, textOf } from './helpers';

const PREFIX = 'cloudverify.';
const PERMISSION = 'cloudverify.service_client.manage';

const find = (id: string): MockServiceClient | undefined =>
  mockDb.serviceClients.find((client) => client.id === id);

const notFound = (id: string): Response =>
  problem(404, `${PREFIX}service_client_not_found`, `The service client '${id}' was not found.`);

/** A fresh secret per call. It is handed out in the answer and never stored. */
const newSecret = (): string => `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');

const secretAnswer = (client: MockServiceClient, status = 200): Response =>
  HttpResponse.json(
    {
      id: client.id,
      clientId: client.clientId,
      secret: newSecret(),
    } satisfies ServiceClientSecretResponse,
    { status, headers: { 'Cache-Control': 'no-store' } },
  );

const base = '/admin/cloud-verify/service-clients';

export const serviceClientsHandlers = [
  http.get(apiUrl(base), async ({ request }) => {
    await delay();
    const session = authorize(request, PERMISSION);
    if (session instanceof Response) return session;
    return HttpResponse.json(mockDb.serviceClients);
  }),

  http.post(apiUrl(base), async ({ request }) => {
    await delay();
    const session = authorize(request, PERMISSION);
    if (session instanceof Response) return session;
    const body: unknown = await request.json().catch(() => null);
    const fields = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const clientId = textOf(fields.clientId);
    const name = textOf(fields.name);
    const errors = new Errors();
    errors.require('clientId', clientId);
    errors.require('name', name);
    if (errors.response) return errors.response;
    if (mockDb.serviceClients.some((client) => client.clientId === clientId)) {
      return problem(
        409,
        `${PREFIX}service_client_id_taken`,
        `The client id '${clientId}' is already in use.`,
        { params: { clientId } },
      );
    }
    const client: MockServiceClient = {
      id: `sc-${clientId}`,
      clientId,
      name,
      isActive: true,
      secretRotatedAt: new Date().toISOString(),
    };
    mockDb.serviceClients.push(client);
    return secretAnswer(client, 201);
  }),

  http.post(apiUrl(`${base}/:id/rotate-secret`), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, PERMISSION);
    if (session instanceof Response) return session;
    const client = find(param(raw, 'id'));
    if (!client) return notFound(param(raw, 'id'));
    // Same instant is possible in a fast test: always move it forward.
    const now = Date.now();
    const before = Date.parse(client.secretRotatedAt);
    client.secretRotatedAt = new Date(now > before ? now : before + 1).toISOString();
    return secretAnswer(client);
  }),

  http.post(apiUrl(`${base}/:id/disable`), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, PERMISSION);
    if (session instanceof Response) return session;
    const client = find(param(raw, 'id'));
    if (!client) return notFound(param(raw, 'id'));
    client.isActive = false;
    return noContent();
  }),

  http.post(apiUrl(`${base}/:id/enable`), async ({ request, params: raw }) => {
    await delay();
    const session = authorize(request, PERMISSION);
    if (session instanceof Response) return session;
    const client = find(param(raw, 'id'));
    if (!client) return notFound(param(raw, 'id'));
    client.isActive = true;
    return noContent();
  }),
];
