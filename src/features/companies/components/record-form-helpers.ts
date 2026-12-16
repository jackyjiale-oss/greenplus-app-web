import type { QueryObserverResult } from '@tanstack/react-query';
import { useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

import { applyServerErrors, getErrorMessage, toAppError } from '@/core/api';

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

/**
 * The ETag side of an edit form: the ETag it was opened with (it moves only on Reload or save, never on a
 * background refetch) and `reload`, which refetches the record and resets the form to it.
 * Could move to a shared form helper when a second feature needs it (users, roles, catalogue).
 */
export function useStaleReload<T extends FieldValues, R extends { etag: string | undefined }>({
  form,
  initialEtag,
  refetch,
  toValues,
}: {
  form: UseFormReturn<T>;
  initialEtag: string | undefined;
  refetch: () => Promise<QueryObserverResult<R>>;
  toValues: (record: R) => T;
}) {
  const [etag, setEtag] = useState(initialEtag);
  const reload = async () => {
    const fresh = await refetch();
    if (fresh.isError || !fresh.data) {
      form.setError('root.server', { type: 'server', message: getErrorMessage(fresh.error) });
      return;
    }
    form.reset(toValues(fresh.data));
    setEtag(fresh.data.etag);
    form.clearErrors('root');
  };
  return { etag, reload };
}
