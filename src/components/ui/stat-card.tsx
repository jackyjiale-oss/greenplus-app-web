import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { formatNumber } from '@/lib/format';

import { Button } from './button';
import { Card, CardContent } from './card';
import { Skeleton } from './skeleton';

export interface StatCardProps {
  label: string;
  value: number | string;
  /** Makes the whole card a link. */
  to?: string;
  /** Shows a skeleton in place of the value. */
  loading?: boolean;
  /** Shows "—" in place of the value. With `onRetry`, the card also offers a retry button and is not a link. */
  error?: boolean;
  onRetry?: () => void;
  /** The visible text of the retry button. Defaults to the common "Try again". */
  retryLabel?: string;
}

/** A dashboard figure with its label. It can show its own loading and error states. */
export function StatCard({ label, value, to, loading, error, onRetry, retryLabel }: StatCardProps) {
  const { t } = useTranslation();
  const shown = error ? '—' : typeof value === 'number' ? formatNumber(value) : value;
  const canRetry = error && onRetry;
  const retryText = retryLabel ?? t('actions.retry');
  const body = (
    <Card
      data-slot="stat-card"
      aria-busy={loading ? true : undefined}
      className="gap-1 py-4 transition-colors group-hover/stat:bg-accent group-focus-visible/stat:ring-3 group-focus-visible/stat:ring-ring"
    >
      <CardContent className="grid gap-1">
        <span className="text-sm text-muted-foreground">{label}</span>
        {loading ? (
          <Skeleton className="h-8 w-16" />
        ) : (
          <span className="text-2xl font-semibold text-foreground">{shown}</span>
        )}
        {canRetry ? (
          <Button
            variant="link"
            size="sm"
            className="justify-self-start px-0"
            // Several cards can fail at once: the name says which one this retries.
            aria-label={t('widgets.retryCard', { retry: retryText, label })}
            onClick={onRetry}
          >
            {retryText}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );

  if (!to || canRetry) return body;
  return (
    <Link to={to} className="group/stat block rounded-xl outline-none">
      {body}
    </Link>
  );
}
