/**
 * The open step-up, if any (docs/auth.md, "Step-up"). The HTTP layer asks for one when a request answers
 * 403 `auth.step_up_required` and holds the request until it settles; the step-up dialog shows while one
 * is open, proves the user's identity with `strategy.stepUp`, then resolves it (the held requests are
 * retried with the new access token) or cancels it (they fail with their 403).
 *
 * A plain module, no React: the dialog reads it with `useSyncExternalStore(subscribe, isOpen)`.
 */

import { StepUpCancelledError } from '@/core/api';

interface PendingStepUp {
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: StepUpCancelledError) => void;
}

let pending: PendingStepUp | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Closes the open step-up first, so subscribers told it settled see it closed. */
function settle(finish: (step: PendingStepUp) => void): void {
  const step = pending;
  if (!step) return;
  pending = null;
  finish(step);
  emit();
}

export const stepUpController = {
  /**
   * Opens a step-up, or joins the one already open: every caller gets the same promise. It resolves when
   * the user proves their identity and rejects when they cancel. Once it settles, the next call opens a
   * new one.
   */
  request(): Promise<void> {
    if (pending) return pending.promise;
    let resolve: () => void = () => undefined;
    let reject: (reason: StepUpCancelledError) => void = () => undefined;
    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    pending = { promise, resolve, reject };
    emit();
    return promise;
  },

  /** The user proved their identity: the held requests are retried. Does nothing when none is open. */
  resolve(): void {
    settle((step) => {
      step.resolve();
    });
  },

  /**
   * The user gave up, or the session ended: the held requests fail (with `StepUpCancelledError`). Does
   * nothing when none is open.
   */
  cancel(): void {
    settle((step) => {
      step.reject(new StepUpCancelledError());
    });
  },

  /** Calls `listener` whenever a step-up opens or settles; returns a function that unsubscribes. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Whether a step-up is waiting for the user. */
  isOpen(): boolean {
    return pending !== null;
  },
};
