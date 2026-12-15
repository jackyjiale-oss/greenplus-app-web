import { afterEach, describe, expect, it, vi } from 'vitest';

import { StepUpCancelledError } from '@/core/api';

import { stepUpController } from './step-up-controller';

afterEach(() => {
  stepUpController.cancel(); // no test leaves a step-up open for the next one
});

describe('stepUpController', () => {
  it('is closed until a step-up is requested', () => {
    expect(stepUpController.isOpen()).toBe(false);
  });

  it('request is single-flight', async () => {
    const first = stepUpController.request();
    const second = stepUpController.request();

    expect(second).toBe(first);
    expect(stepUpController.isOpen()).toBe(true);

    stepUpController.resolve();
    await expect(first).resolves.toBeUndefined();

    // Settled: the next request opens a new step-up.
    const next = stepUpController.request();
    expect(next).not.toBe(first);
    expect(stepUpController.isOpen()).toBe(true);
    stepUpController.resolve();
    await next;
  });

  it('cancel rejects the pending promise', async () => {
    const pending = stepUpController.request();

    stepUpController.cancel();

    await expect(pending).rejects.toBeInstanceOf(StepUpCancelledError);
    expect(stepUpController.isOpen()).toBe(false);
  });

  it('resolve settles it and closes', async () => {
    const pending = stepUpController.request();

    stepUpController.resolve();

    await expect(pending).resolves.toBeUndefined();
    expect(stepUpController.isOpen()).toBe(false);
  });

  it('ignores resolve and cancel when nothing is pending', () => {
    const listener = vi.fn();
    const unsubscribe = stepUpController.subscribe(listener);

    stepUpController.resolve();
    stepUpController.cancel();

    expect(listener).not.toHaveBeenCalled();
    expect(stepUpController.isOpen()).toBe(false);
    unsubscribe();
  });

  it('tells subscribers when it opens and closes, until they unsubscribe', async () => {
    const listener = vi.fn();
    const unsubscribe = stepUpController.subscribe(listener);

    const pending = stepUpController.request();
    expect(listener).toHaveBeenCalledTimes(1);
    void stepUpController.request(); // the same step-up: nothing changed
    expect(listener).toHaveBeenCalledTimes(1);
    stepUpController.resolve();
    expect(listener).toHaveBeenCalledTimes(2);
    await pending;

    unsubscribe();
    const next = stepUpController.request();
    stepUpController.cancel();
    await expect(next).rejects.toThrow();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('is closed when subscribers are told it settled', async () => {
    const seen: boolean[] = [];
    const unsubscribe = stepUpController.subscribe(() => seen.push(stepUpController.isOpen()));

    const pending = stepUpController.request();
    stepUpController.resolve();
    await pending;

    expect(seen).toEqual([true, false]);
    unsubscribe();
  });
});
