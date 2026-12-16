import type { QueryObserverResult } from '@tanstack/react-query';
import { useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

import { getErrorMessage } from '@/core/api';

/**
 * The ETag side of an edit form: the ETag it was opened with (it moves only on Reload or save, never on a
 * background refetch) and `reload`, which refetches the record and resets the form to it.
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
