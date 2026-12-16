import { http, HttpResponse } from 'msw';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb } from '../db';
import { problem } from '../problem';
import { authorize, Errors, parseInstant } from './helpers';

/** The API's `EntityChangeAction` names; `action` accepts only this exact spelling. */
const ACTIONS: readonly string[] = ['Created', 'Updated', 'Deleted', 'SoftDeleted', 'Restored'];

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

function listAuditTrails(request: Request): Response {
  const session = authorize(request, 'audit.trails.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? '-occurredAt';
  if (sort !== '-occurredAt' && sort !== 'occurredAt') {
    return problem(400, 'pagination.invalid_sort', `The sort '${sort}' is not supported.`);
  }
  const text = (name: string): string => (url.searchParams.get(name) ?? '').trim();
  const errors = new Errors();
  const action = text('action');
  if (action && !ACTIONS.includes(action)) {
    errors.add('Action', `'${action}' is not a known action.`);
  }
  const from = text('from') ? parseInstant(text('from')) : null;
  const to = text('to') ? parseInstant(text('to')) : null;
  if (text('from') && from === null)
    errors.add('From', "The 'From' field is not an ISO 8601 date.");
  if (text('to') && to === null) errors.add('To', "The 'To' field is not an ISO 8601 date.");
  if (from !== null && to !== null && to < from) {
    errors.add('To', "The 'To' field must not be earlier than 'From'.");
  }
  if (errors.response) return errors.response;

  const [module, entityType, entityId] = [text('module'), text('entityType'), text('entityId')];
  const [userId, changeSetId] = [text('userId'), text('changeSetId')];
  const direction = sort.startsWith('-') ? -1 : 1;
  const trails = mockDb.auditTrails
    .filter((e) => !module || same(e.module, module))
    .filter((e) => !entityType || same(e.entityType, entityType))
    .filter((e) => !entityId || same(e.entityId, entityId))
    .filter((e) => !userId || e.userId === userId)
    .filter((e) => !changeSetId || e.changeSetId === changeSetId)
    .filter((e) => !action || e.action === action)
    .filter((e) => from === null || Date.parse(e.occurredAt) >= from)
    .filter((e) => to === null || Date.parse(e.occurredAt) <= to)
    .sort(
      (a, b) =>
        direction * (Date.parse(a.occurredAt) - Date.parse(b.occurredAt)) ||
        direction * (Number(a.id) - Number(b.id)),
    );
  return HttpResponse.json(cursorPage(trails, url));
}

export const auditTrailsHandlers = [
  http.get(apiUrl('/admin/audit/trails'), ({ request }) => listAuditTrails(request)),
];
