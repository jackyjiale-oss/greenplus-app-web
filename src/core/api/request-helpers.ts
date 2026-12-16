import type { AxiosRequestConfig } from 'axios';

import { isAppError } from './errors';

/** Request config that makes an update conditional on the resource still having this ETag. */
export function withIfMatch(etag: string): AxiosRequestConfig {
  return { headers: { 'If-Match': etag } };
}

/** A fresh key for an `Idempotency-Key` header: send the same key again to retry the same operation. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

/**
 * Whether a retry of a create should send the same `Idempotency-Key` again, after it failed with `error`.
 * Keep it when the outcome is unknown (a 5xx, a network error, a timeout), so a retry cannot create twice,
 * and when the API says the first request is still running or asks to try later (408, 429, 409
 * `idempotency.in_progress`). After any other 4xx the API refused the request: the user will change it,
 * and the same key with another body is 422 `idempotency.key_reused`, so make a new key.
 */
export function shouldKeepIdempotencyKey(error: unknown): boolean {
  if (!isAppError(error)) return true;
  const { status, code } = error;
  if (code === 'idempotency.in_progress' || status === 408 || status === 429) return true;
  return status < 400 || status >= 500;
}

/**
 * Reads one header, case-insensitively, from Axios `AxiosHeaders` (through `.get`) or a plain object.
 * Total: anything unreadable gives undefined.
 */
export function headerOf(headers: unknown, name: string): string | undefined {
  if (typeof headers !== 'object' || headers === null) return undefined;
  const wanted = name.toLowerCase();
  const get = (headers as { get?: unknown }).get;
  let value: unknown;
  if (typeof get === 'function') {
    value = (get as (header: string) => unknown).call(headers, name);
  } else {
    const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === wanted);
    value = key === undefined ? undefined : (headers as Record<string, unknown>)[key];
  }
  const text = Array.isArray(value) ? (value[0] as unknown) : value;
  return typeof text === 'string' && text !== '' ? text : undefined;
}

/** The `ETag` of a response, from `response.headers`. */
export function etagOf(headers: unknown): string | undefined {
  return headerOf(headers, 'etag');
}
