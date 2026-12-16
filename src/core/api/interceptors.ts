import { type AxiosInstance, type InternalAxiosRequestConfig, isAxiosError } from 'axios';

import type { Logger } from '@/core/logger';

import { type HttpAuthAdapter, StepUpCancelledError } from './auth-bridge';
import { AppError, toAppError } from './errors';

export interface InterceptorDeps {
  getLocale: () => string;
  createRequestId: () => string;
  getHttpAuth: () => HttpAuthAdapter | null;
  logger: Pick<Logger, 'debug' | 'error' | 'warn'>;
  /** A toast for errors every screen would otherwise have to handle itself (403, offline, timeout). */
  notifyError: (error: AppError) => void;
}

/** Answers every screen would otherwise have to handle itself: no connection, no answer in time. */
const NOTIFIED_CODES = new Set(['NETWORK_ERROR', 'TIMEOUT']);

/** The API's 403 that asks for a step-up: it is handled by holding the request, never toasted. */
const STEP_UP_REQUIRED = 'auth.step_up_required';

/** The step-up endpoint: a second guard, for a step-up request sent without `_stepUpRequest`. */
const STEP_UP_PATH = 'auth/step-up';

/** Gets a toast (unless the request is `silent`): any 403 but a step-up, offline, a timeout. */
const isGloballyNotified = (error: AppError) =>
  NOTIFIED_CODES.has(error.code) || (error.status === 403 && error.code !== STEP_UP_REQUIRED);

/**
 * 401s that say the session is over for good: signed in elsewhere (one portal session per user) or
 * revoked. A refresh cannot bring it back, so none is attempted.
 */
const DEAD_SESSION_CODES = new Set(['auth.session_replaced', 'auth.session_not_active']);
const isDeadSession = (error: AppError) =>
  error.status === 401 && DEAD_SESSION_CODES.has(error.code);

/**
 * A failure that says nothing about the session: no answer from the server (offline, timeout,
 * cancelled), a server fault (5xx), or "not now" (408, or 429 from the refresh endpoint's rate limit).
 * When the refresh fails this way the session may well still be valid, so it is kept; any other failure
 * (the refresh was refused, or the adapter has a bug) expires it.
 */
const TRANSIENT_CODES = new Set(['NETWORK_ERROR', 'TIMEOUT', 'CANCELLED']);
const TRY_AGAIN_STATUSES = new Set([408, 429]);
const isTransient = (error: AppError) =>
  TRANSIENT_CODES.has(error.code) || error.status >= 500 || TRY_AGAIN_STATUSES.has(error.status);

/**
 * A URL or path cut at its first `?` or `#`: queries often carry tokens (`?token=...`). It cuts instead of
 * using a `.*` regex, because `.` does not match line breaks and a query can hold them (unencoded text).
 */
function withoutQuery(url: string | undefined): string | undefined {
  if (url === undefined) return undefined;
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

/**
 * Whether the request is the step-up itself: flagged `_stepUpRequest` (the strategy's call), or sent to
 * `/auth/step-up` (`auth/step-up` too, with any query), as a generated client would.
 */
const isStepUpRequest = (config: InternalAxiosRequestConfig) =>
  config._stepUpRequest === true || withoutQuery(config.url)?.replace(/^\/+/, '') === STEP_UP_PATH;

/**
 * The original 403, marked as a step-up the user cancelled (`isStepUpCancelled`): the same code, status
 * and details, so a caller that checks the code still sees `auth.step_up_required`.
 */
function asStepUpCancelled(appError: AppError): AppError {
  return new AppError({
    code: appError.code,
    message: appError.message,
    status: appError.status,
    requestId: appError.requestId,
    traceId: appError.traceId,
    params: appError.params,
    fieldErrors: appError.fieldErrors,
    retryAfterSeconds: appError.retryAfterSeconds,
    userMessage: appError.userMessage,
    stepUpCancelled: true,
    cause: appError.cause,
  });
}

/** What every log entry about a request carries. The URL has no query string or fragment. */
function requestContext(appError: AppError, config: InternalAxiosRequestConfig | undefined) {
  return {
    requestId: appError.requestId,
    status: appError.status,
    code: appError.code,
    method: config?.method,
    url: withoutQuery(config?.url),
  };
}

/** Installs the request/response interceptors (spec §6.1) on an Axios instance. */
export function installInterceptors(instance: AxiosInstance, deps: InterceptorDeps): void {
  // How many refreshes have completed. A request sent before the latest one carries the old session:
  // its 401 is expected and it only needs retrying, not another refresh.
  let refreshEpoch = 0;
  // How many step-ups have completed. A 403 for a request sent before the latest one only needs retrying.
  let stepUpEpoch = 0;

  instance.interceptors.request.use((config) => {
    config.headers.set('Accept-Language', deps.getLocale());
    if (!config.headers.has('X-Request-Id'))
      config.headers.set('X-Request-Id', deps.createRequestId());
    config._refreshEpoch = refreshEpoch;
    config._stepUpEpoch = stepUpEpoch;
    const prepared = deps.getHttpAuth()?.prepareRequest(config) ?? config;
    deps.logger.debug(
      `HTTP ${(prepared.method ?? 'get').toUpperCase()} ${withoutQuery(prepared.url) ?? ''}`,
      {
        requestId: prepared.headers.get('X-Request-Id'),
      },
    );
    return prepared;
  });

  // One refresh in flight at a time, shared by every request that got a 401 meanwhile.
  let refreshing: Promise<void> | null = null;
  // Likewise one step-up at a time, shared by every request that needed one meanwhile.
  let steppingUp: Promise<void> | null = null;

  instance.interceptors.response.use(undefined, async (error: unknown) => {
    const appError = toAppError(error);
    const config: InternalAxiosRequestConfig | undefined = isAxiosError(error)
      ? error.config
      : undefined;
    const auth = deps.getHttpAuth();

    // Signed in elsewhere or revoked: over for good. No refresh, no retry, no toast: the session ends and
    // the guards take the user to the login page, which says why. This holds for every request, the
    // refresh call and a retry included.
    if (auth && isDeadSession(appError)) {
      deps.logger.warn('HTTP session ended by the server', requestContext(appError, config));
      auth.onSessionExpired(appError);
      throw appError;
    }

    if (appError.status === 401 && config && auth && !config.skipAuthRefresh) {
      if (config._retried) {
        deps.logger.warn('HTTP request still unauthorised after refreshing the session', {
          error: appError,
          ...requestContext(appError, config),
        });
        auth.onSessionExpired(appError); // still unauthorised after a successful refresh
        throw appError;
      }
      try {
        if ((config._refreshEpoch ?? refreshEpoch) >= refreshEpoch) {
          refreshing ??= auth
            .refresh()
            .then(() => {
              refreshEpoch += 1;
            })
            .finally(() => {
              refreshing = null;
            });
        }
        await refreshing;
      } catch (refreshError) {
        // `toAppError`, never the raw error: an Axios error carries the request (URL query, body strings).
        const refreshAppError = toAppError(refreshError);
        deps.logger.warn('HTTP session refresh failed', {
          error: appError,
          ...requestContext(appError, config),
          refreshError: refreshAppError,
        });
        if (isTransient(refreshAppError)) {
          // A network blip, a server fault or a rate limit is not an answer about the session: keep it,
          // and tell the caller why the request failed.
          if (!config.silent && isGloballyNotified(refreshAppError))
            deps.notifyError(refreshAppError);
          throw refreshAppError;
        }
        // The refresh's own answer says why when it found the session replaced or revoked.
        auth.onSessionExpired(isDeadSession(refreshAppError) ? refreshAppError : appError);
        throw appError;
      }
      deps.logger.debug(
        'HTTP request unauthorised, retrying after refreshing the session',
        requestContext(appError, config),
      );
      return instance({ ...config, _retried: true });
    }

    // A sensitive action needs a fresh proof of identity: hold the request until the user gives it, then
    // retry it once. Never for the step-up request itself or a request already retried after one.
    if (
      appError.code === STEP_UP_REQUIRED &&
      appError.status === 403 &&
      config &&
      auth?.stepUp &&
      !config._steppedUp &&
      !isStepUpRequest(config)
    ) {
      try {
        if ((config._stepUpEpoch ?? stepUpEpoch) >= stepUpEpoch) {
          steppingUp ??= auth
            .stepUp()
            .then(() => {
              stepUpEpoch += 1;
            })
            .finally(() => {
              steppingUp = null;
            });
        }
        await steppingUp;
      } catch (stepUpError) {
        // The caller gets the 403 it would have had, and no toast. Cancelled is the user's choice: the 403
        // is marked so that the caches and forms show nothing either. Any other rejection is a fault in
        // the step-up, logged summarised (never the raw error), and the 403 stays a normal error.
        if (stepUpError instanceof StepUpCancelledError) {
          deps.logger.debug('HTTP step-up cancelled', requestContext(appError, config));
          throw asStepUpCancelled(appError);
        }
        deps.logger.warn('HTTP step-up failed', {
          ...requestContext(appError, config),
          stepUpError: toAppError(stepUpError),
        });
        throw appError;
      }
      deps.logger.debug(
        'HTTP request needed a step-up, retrying after it',
        requestContext(appError, config),
      );
      // Through the instance, so the request interceptor runs again and sends the new access token.
      return instance({ ...config, _steppedUp: true });
    }

    if (appError.code !== 'CANCELLED') {
      const level = appError.status === 0 || appError.status >= 500 ? 'error' : 'warn';
      deps.logger[level]('HTTP request failed', {
        error: appError,
        ...requestContext(appError, config),
      });
    }
    if (!config?.silent && isGloballyNotified(appError)) deps.notifyError(appError);
    throw appError;
  });
}
