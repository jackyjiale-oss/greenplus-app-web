import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/components/feedback';
import { Button } from '@/components/ui/button';

/**
 * The error view of a cursor-paged list. A stale or foreign `?cursor=` makes the API answer 400 and "Try again"
 * would repeat it, so it also offers the first page.
 */
export function ListError({
  error,
  onRetry,
  onReset,
}: {
  error: unknown;
  onRetry: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation('account');
  return (
    <div className="grid justify-items-center gap-3">
      <ErrorState error={error} onRetry={onRetry} />
      <Button type="button" variant="outline" onClick={onReset}>
        {t('list.backToFirstPage')}
      </Button>
    </div>
  );
}
