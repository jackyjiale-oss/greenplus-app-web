import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';

import { translateKey } from '@/core/i18n';

import {
  CODE_PATTERN,
  getErrorMessage,
  getFieldErrors,
  isStepUpCancelled,
  toAppError,
} from './errors';

/**
 * Maps server-side validation errors onto form fields (spec §7.7) and focuses the first one.
 * The API names fields in PascalCase (`Email`), so a key is matched case-insensitively to the form's
 * own field names (`email`); a key that matches no field becomes a `root.server` error. A message that is
 * a known key under `validation:server.*` (an UPPER_SNAKE_CASE code such as "ALREADY_EXISTS") is
 * translated; anything else is shown as sent. Returns false when the error carried no field errors,
 * so the caller can fall back to a toast or a form-level message.
 *
 * A cancelled step-up (`isStepUpCancelled`) returns true and sets nothing: the user chose to stop, so the
 * form keeps its values and shows no error, and the caller's fallback is skipped with no extra check.
 */
export function applyServerErrors<TValues extends FieldValues>(
  form: Pick<UseFormReturn<TValues>, 'setError' | 'getValues'>,
  error: unknown,
): boolean {
  if (isStepUpCancelled(error)) return true;
  const entries = Object.entries(getFieldErrors(error));
  const fields = Object.keys(form.getValues());
  let focused = false;
  entries.forEach(([name, message]) => {
    const translated = CODE_PATTERN.test(message)
      ? translateKey(`validation:server.${message}`)
      : undefined;
    const text = translated ?? message;
    const field = fields.find((candidate) => candidate.toLowerCase() === name.toLowerCase());
    if (field === undefined) {
      form.setError('root.server', { type: 'server', message: text });
      return;
    }
    form.setError(
      field as Path<TValues>,
      { type: 'server', message: text },
      { shouldFocus: !focused },
    );
    focused = true;
  });
  return entries.length > 0;
}

/**
 * Puts a failed save on the form: a 412 as `root.stale`, field errors on their fields, anything else
 * (or field errors that name no field) as `root.server`.
 */
export function showSaveError<T extends FieldValues>(form: UseFormReturn<T>, error: unknown): void {
  const appError = toAppError(error);
  if (appError.status === 412) {
    form.setError('root.stale', { type: 'server', message: getErrorMessage(appError) });
  } else if (!applyServerErrors(form, appError) || form.formState.errors.root?.server) {
    form.setError('root.server', { type: 'server', message: getErrorMessage(appError) });
  }
}
