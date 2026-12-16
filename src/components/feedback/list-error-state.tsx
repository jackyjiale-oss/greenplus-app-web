import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

import { ErrorState } from './error-state';

export interface ListErrorStateProps {
  error: unknown;
  onRetry: () => void;
  /** Drops the cursor and the sort (`useCursorPagination().clear`). */
  onClear: () => void;
}

/**
 * The error view of a cursor-paged list that has no data. A stale or foreign `?cursor=` or `?sort=` makes the
 * API answer 400 and "Try again" would repeat it, so it also offers the first page.
 */
export function ListErrorState({ error, onRetry, onClear }: ListErrorStateProps) {
  const { t } = useTranslation('common');
  return (
    <div className="grid justify-items-center gap-3">
      <ErrorState error={error} onRetry={onRetry} />
      <Button type="button" variant="outline" onClick={onClear}>
        {t('list.backToFirstPage')}
      </Button>
    </div>
  );
}
