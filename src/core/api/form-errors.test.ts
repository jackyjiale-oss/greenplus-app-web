import { act, renderHook } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import { i18n } from '@/core/i18n';

import { AppError } from './errors';
import { applyServerErrors } from './form-errors';

describe('applyServerErrors', () => {
  it('treats a cancelled step-up as handled: nothing to show, the form stays as it was', () => {
    const { result } = renderHook(() =>
      useForm<{ name: string }>({ defaultValues: { name: 'typed' } }),
    );
    const error = new AppError({
      code: 'auth.step_up_required',
      message: 'Confirm your identity to continue.',
      status: 403,
      stepUpCancelled: true,
    });

    let applied = false;
    act(() => {
      applied = applyServerErrors(result.current, error);
    });

    expect(applied).toBe(true);
    expect(result.current.formState.errors).toEqual({});
    expect(result.current.getValues('name')).toBe('typed');
  });

  it('maps server field errors onto the form and reports whether any applied', () => {
    const { result } = renderHook(() =>
      useForm<{ name: string; email: string }>({ defaultValues: { name: '', email: '' } }),
    );
    const error = new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Invalid',
      status: 422,
      fieldErrors: { name: ['Already taken'] },
    });

    let applied = false;
    act(() => {
      applied = applyServerErrors(result.current, error);
    });

    expect(applied).toBe(true);
    expect(result.current.getFieldState('name').error).toMatchObject({
      type: 'server',
      message: 'Already taken',
    });
    expect(applyServerErrors(result.current, new Error('boom'))).toBe(false);
  });

  it('maps PascalCase server fields onto camelCase form fields', () => {
    const { result } = renderHook(() =>
      useForm<{ email: string }>({ defaultValues: { email: '' } }),
    );
    const error = new AppError({
      code: 'validation.failed',
      message: 'Invalid',
      status: 400,
      fieldErrors: { Email: ['Taken'] },
    });
    act(() => {
      applyServerErrors(result.current, error);
    });
    expect(result.current.getFieldState('email').error?.message).toBe('Taken');
  });

  it('unknown field becomes root.server', () => {
    const { result } = renderHook(() =>
      useForm<{ email: string }>({ defaultValues: { email: '' } }),
    );
    const setError = vi.spyOn(result.current, 'setError');
    const error = new AppError({
      code: 'validation.failed',
      message: 'Invalid',
      status: 400,
      fieldErrors: { Nope: ['Bad'] },
    });

    const applied = applyServerErrors(result.current, error);

    expect(applied).toBe(true);
    expect(setError).toHaveBeenCalledExactlyOnceWith('root.server', {
      type: 'server',
      message: 'Bad',
    });
  });

  describe('with the validation:server namespace', () => {
    const applyFields = (fields: Record<string, string>) => {
      const { result } = renderHook(() =>
        useForm<Record<string, string>>({
          defaultValues: { name: '', email: '', nick: '', unknown: '' },
        }),
      );
      const error = new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Invalid',
        status: 422,
        fieldErrors: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, [v]])),
      });
      act(() => {
        applyServerErrors(result.current, error);
      });
      return (name: string) => result.current.getFieldState(name).error?.message;
    };

    it('translates a known UPPER_SNAKE_CASE code and shows any other message as sent', () => {
      const messageOf = applyFields({
        name: 'ALREADY_EXISTS',
        email: 'constructor',
        nick: 'Too short',
        unknown: 'NOT_A_KNOWN_CODE',
      });

      expect(messageOf('name')).toBe('This value is already in use');
      expect(messageOf('email')).toBe('constructor');
      expect(messageOf('nick')).toBe('Too short');
      expect(messageOf('unknown')).toBe('NOT_A_KNOWN_CODE');
    });

    it('translates into the current language', async () => {
      await i18n.changeLanguage('ms');

      expect(applyFields({ name: 'ALREADY_EXISTS' })('name')).toBe('Nilai ini sudah digunakan');
    });
  });
});
