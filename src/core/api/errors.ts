import { type AxiosError, isAxiosError, isCancel } from 'axios';
import { z } from 'zod';

import { i18n, translateKey } from '@/core/i18n';
import { safeString } from '@/lib/safe-string';

import { headerOf } from './request-helpers';

export const ERROR_CODES = [
  'NETWORK_ERROR',
  'TIMEOUT',
  'CANCELLED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'CONFLICT',
  'RATE_LIMITED',
  'SERVER_ERROR',
  'UNKNOWN',
] as const;
export type KnownErrorCode = (typeof ERROR_CODES)[number];

export interface AppErrorInit {
  code: string;
  /** Technical message, for logs. Show users `getErrorMessage(error)` instead. */
  message: string;
  /** HTTP status, or 0 when there was no response (network error, timeout, cancellation). */
  status: number;
  requestId?: string;
  /** The API's trace id, to quote to support. */
  traceId?: string;
  /** Values for the code's message template. */
  params?: Record<string, unknown>;
  /** Validation messages by field, as the API names the fields. */
  fieldErrors?: Record<string, string[]>;
  /** Seconds to wait before retrying, from `Retry-After` (429 and 503). */
  retryAfterSeconds?: number;
  /** A message from a 4xx response, assumed user-facing and localised via Accept-Language. */
  userMessage?: string;
  /**
   * The request needed a step-up and the user cancelled it (the error is the original 403
   * `auth.step_up_required`). Not a failure to show: see `isStepUpCancelled`.
   */
  stepUpCancelled?: boolean;
  cause?: unknown;
}

/** The single error type every API failure is normalised into (spec §6.1). */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly traceId?: string;
  readonly params?: Record<string, unknown>;
  readonly fieldErrors?: Record<string, string[]>;
  readonly retryAfterSeconds?: number;
  readonly userMessage?: string;
  readonly stepUpCancelled?: boolean;

  constructor({
    code,
    message,
    status,
    requestId,
    traceId,
    params,
    fieldErrors,
    retryAfterSeconds,
    userMessage,
    stepUpCancelled,
    cause,
  }: AppErrorInit) {
    super(message, { cause });
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.traceId = traceId;
    this.params = params;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = retryAfterSeconds;
    this.userMessage = userMessage;
    if (stepUpCancelled) this.stepUpCancelled = true;
  }
}

export function isAppError(value: unknown): value is AppError {
  try {
    return value instanceof AppError;
  } catch {
    // `instanceof` throws for a revoked proxy, which is not an AppError.
    return false;
  }
}

/**
 * Whether the error says the user cancelled a step-up the request needed. It is not a failure: the user
 * chose to stop, so nothing is shown. The query and mutation caches neither toast nor log it, and
 * `applyServerErrors` reports it as handled, so a form stays exactly as it was. Code that shows an error
 * some other way (component state, a dialog) checks this first.
 */
export function isStepUpCancelled(error: unknown): boolean {
  return isAppError(error) && error.stepUpCancelled === true;
}

/** The API's error body: RFC 9457 ProblemDetails plus `code`, `params`, `traceId` and `errors`. Adapt HERE if it changes. */
const lenient = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

/** Keeps the fields whose value is an array, and in it only the strings; drops everything else. */
const fieldErrorsSchema = z.record(z.string(), z.unknown()).transform((record) => {
  const kept = Object.entries(record).flatMap(([name, value]) => {
    const messages = Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string')
      : [];
    return messages.length > 0 ? [[name, messages] as const] : [];
  });
  return Object.fromEntries(kept);
});

// Every field is parsed on its own: one field of the wrong type never costs the others.
const errorBodySchema = z.object({
  type: lenient(z.string()),
  title: lenient(z.string()),
  status: lenient(z.unknown()),
  detail: lenient(z.string()),
  code: lenient(z.string()),
  params: lenient(z.record(z.string(), z.unknown())),
  traceId: lenient(z.string()),
  errors: lenient(fieldErrorsSchema),
});

function codeForStatus(status: number): KnownErrorCode {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 400 || status === 422) return 'VALIDATION_ERROR';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'SERVER_ERROR';
  return 'UNKNOWN';
}

/**
 * Codes are either the template's UPPER_SNAKE_CASE (`NOT_FOUND`) or the API's dotted lower-case form
 * (`auth.invalid_credentials`, `http.401`). The code comes from the server, so only a code of one of
 * these shapes is ever used inside a translation key: `constructor`, `toString` or `__proto__` would
 * otherwise resolve to inherited properties instead of translations.
 */
export const CODE_PATTERN = /^(?:[A-Z][A-Z0-9_]*|[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)$/;

const asString = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** `Retry-After` is whole seconds or an HTTP date; either becomes seconds from now (never negative). */
function retryAfterOf(headers: unknown): number | undefined {
  const raw = headerOf(headers, 'retry-after')?.trim();
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) return Number(raw);
  const at = Date.parse(raw);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - Date.now()) / 1000));
}

function requestIdOf(error: AxiosError): string | undefined {
  return (
    headerOf(error.response?.headers, 'x-request-id') ??
    asString(error.config?.headers.get('X-Request-Id'))
  );
}

/**
 * Normalises anything thrown by an API call into an AppError. Total: it never throws, whatever was
 * thrown. Anything can be thrown in JavaScript, and this runs in the last-resort error paths (the
 * query caches, the retry policy, the error screens), where a throw would hide the original error.
 */
export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  try {
    return classify(error);
  } catch {
    // A value that cannot even be inspected (a revoked proxy, a throwing getter or `toString`).
    return new AppError({
      code: 'UNKNOWN',
      message: safeString(error, 'Unrepresentable thrown value'),
      status: 0,
      cause: error,
    });
  }
}

function classify(error: unknown): AppError {
  if (isCancel(error)) {
    return new AppError({
      code: 'CANCELLED',
      message: 'Request cancelled',
      status: 0,
      cause: error,
    });
  }
  if (isAxiosError<unknown>(error)) {
    const requestId = requestIdOf(error);
    if (!error.response) {
      const code =
        error.code === 'ETIMEDOUT'
          ? 'TIMEOUT'
          : error.code === 'ECONNABORTED'
            ? 'CANCELLED'
            : 'NETWORK_ERROR';
      return new AppError({ code, message: error.message, status: 0, requestId, cause: error });
    }
    const { status, data } = error.response;
    const parsed = errorBodySchema.safeParse(data);
    const body = parsed.success ? parsed.data : {};
    return new AppError({
      code: body.code ?? codeForStatus(status),
      message: body.detail ?? body.title ?? error.message,
      status,
      requestId,
      traceId: body.traceId,
      params: body.params,
      fieldErrors: body.errors,
      retryAfterSeconds: retryAfterOf(error.response.headers),
      // A 5xx body is the server's technical text (`pg: connection refused`): logs only, never users.
      userMessage: status < 500 ? body.detail : undefined,
      cause: error,
    });
  }
  const message = error instanceof Error ? error.message : safeString(error);
  return new AppError({ code: 'UNKNOWN', message, status: 0, cause: error });
}

/**
 * A translated, user-friendly message for any error (spec §6.1), the first of:
 * 1. status 429: `errors:rateLimited` with the seconds to wait (`errors:codes.RATE_LIMITED` without a `Retry-After`),
 * 2. status 412: `errors:stale`,
 * 3. a translation for the error code (`errors:codes.<code>`; add keys for backend-specific codes),
 * 4. the server's own `detail` for a 4xx response (reached only when the code has no translation),
 * 5. a generic translated message. 5xx server messages are never shown.
 */
export function getErrorMessage(error: unknown): string {
  const appError = toAppError(error);
  if (appError.status === 429) {
    if (appError.retryAfterSeconds === undefined) return i18n.t('errors:codes.RATE_LIMITED');
    return i18n.t('errors:rateLimited', {
      seconds: Math.max(1, Math.ceil(appError.retryAfterSeconds)),
    });
  }
  if (appError.status === 412) return i18n.t('errors:stale');
  const forCode = CODE_PATTERN.test(appError.code)
    ? translateKey(`errors:codes.${appError.code}`)
    : undefined;
  if (forCode) return forCode;
  const isClientError = appError.status >= 400 && appError.status < 500;
  if (isClientError && appError.userMessage) return appError.userMessage;
  return i18n.t(appError.status >= 500 ? 'errors:codes.SERVER_ERROR' : 'errors:codes.UNKNOWN');
}

/** The first message of each field's validation errors, keyed as the API names the fields. */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!isAppError(error)) return {};
  return Object.fromEntries(
    Object.entries(error.fieldErrors ?? {}).flatMap(([name, messages]) => {
      const message = messages[0];
      return typeof message === 'string' && message !== '' ? [[name, message] as const] : [];
    }),
  );
}
