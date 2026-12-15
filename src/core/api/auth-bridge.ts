import type { InternalAxiosRequestConfig } from 'axios';

import type { AppError } from './errors';

/**
 * How the HTTP layer talks to the auth layer without importing it (core/auth imports core/api).
 * The auth layer registers an adapter for the active strategy when its provider mounts.
 */
export interface HttpAuthAdapter {
  /** Adds credentials to an outgoing request (cookie strategy: `withCredentials`; token strategy: a header). */
  prepareRequest: (config: InternalAxiosRequestConfig) => InternalAxiosRequestConfig;
  /**
   * Renews the session; rejects when it cannot be renewed. Requests it makes through `http` must pass
   * `skipAuthRefresh: true`: otherwise their own 401 would wait for this very refresh and never settle.
   */
  refresh: () => Promise<void>;
  /**
   * Called with the 401 that ended the session: a dead-session answer (`auth.session_replaced`,
   * `auth.session_not_active`, which is never refreshed), a request still unauthorised after refreshing,
   * or a refresh that was refused or failed for a reason other than connectivity (offline, timeout,
   * cancelled), a 5xx, a 408 or a 429: those keep the session, and the request fails with that error.
   * May be called more than once for one ending (concurrent requests); later calls must do nothing.
   */
  onSessionExpired: (cause: AppError) => void;
  /**
   * Asks the user to prove their identity again after a 403 `auth.step_up_required`. Resolves once the
   * step-up succeeded (the request is then retried once) and rejects when the user cancels it (the
   * request fails with the original 403), with a `StepUpCancelledError`. Without it, the 403 just fails.
   */
  stepUp?: () => Promise<void>;
}

/**
 * How `stepUp` rejects when the user cancels the step-up (or the session ends meanwhile). The HTTP layer
 * tells it apart from a step-up that failed for another reason, which it logs as a fault.
 */
export class StepUpCancelledError extends Error {
  override readonly name = 'StepUpCancelledError';

  constructor() {
    super('The step-up was cancelled.');
  }
}

let adapter: HttpAuthAdapter | null = null;

/** Registers the auth adapter; returns a function that unregisters it. */
export function registerHttpAuth(next: HttpAuthAdapter): () => void {
  adapter = next;
  return () => {
    if (adapter === next) adapter = null;
  };
}

export function getHttpAuth(): HttpAuthAdapter | null {
  return adapter;
}
