import { HttpResponse } from 'msw';

import type { CreatedResponse } from '@/api/generated/model';
import type { Permission } from '@/config/permissions';

import type { MockSession } from '../db';
import { problem } from '../problem';
import { requirePermission, requireSession } from '../session';

/** Helpers every mock admin handler shares (console companies, company admin, auth administration). */

export const noContent = (etag?: string): Response =>
  new HttpResponse(null, { status: 204, headers: etag ? { ETag: etag } : undefined });

/** 201 with `{ id }`; `location` (the API's `Location` header) is set when the route has one. */
export const created = (id: string, location?: string): Response =>
  HttpResponse.json({ id } satisfies CreatedResponse, {
    status: 201,
    headers: location ? { Location: location } : undefined,
  });

export const param = (raw: unknown, name: string): string =>
  (raw as Record<string, string | undefined>)[name] ?? '';

/** The 412 for an `If-Match` that does not name the current version (`*` matches; no header: no check). */
export function preconditionFailed(request: Request, etag: string): Response | null {
  const ifMatch = request.headers.get('if-match');
  return ifMatch && ifMatch !== '*' && ifMatch !== etag
    ? problem(412, 'concurrency.precondition_failed', 'The data changed since you loaded it.')
    : null;
}

/** The session when it holds `permission`, otherwise the 401 or 403 to answer with. */
export function authorize(request: Request, permission: Permission): MockSession | Response {
  const session = requireSession(request);
  if (session instanceof Response) return session;
  return requirePermission(session, permission) ?? session;
}

export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const parsed: unknown = await request.json().catch(() => null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

export const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const requiredMessage = (field: string): string => `The '${field}' field is required.`;

export const validationFailed = (errors: Record<string, string[]>): Response =>
  problem(400, 'validation.failed', 'One or more validation errors occurred.', { errors });

/** Collects the first problem of each field so one answer lists them all, as the API's validators do. */
export class Errors {
  readonly errors: Record<string, string[]> = {};
  add(field: string, message: string): void {
    this.errors[field] ??= [message];
  }
  require(field: string, value: string): void {
    if (!value) this.add(field, requiredMessage(field));
  }
  get response(): Response | null {
    return Object.keys(this.errors).length > 0 ? validationFailed(this.errors) : null;
  }
}

const INSTANT = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/** An ISO 8601 date or date-time as an instant (no offset means UTC; a date alone is midnight), or null. */
export function parseInstant(value: string): number | null {
  if (!INSTANT.test(value)) return null;
  const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
  const ms = Date.parse(value.includes('T') && !hasOffset ? `${value}Z` : value);
  return Number.isNaN(ms) ? null : ms;
}
