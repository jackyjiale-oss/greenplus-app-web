import { useTranslation } from 'react-i18next';

import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import type { CompanyApp } from '@/features/company-devices';
import { formatDate, formatNumber } from '@/lib/format';

/** An app that expires within this many days is flagged. */
const WARN_DAYS = 30;
const DAY_MS = 86_400_000;

/** Whole days from today to a `yyyy-mm-dd` date, in local time (no UTC parsing). `null` if unparsable. */
function daysUntil(isoDate: string, now: Date): number | null {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const expiry = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // round, not floor: a daylight-saving change makes a local day 23 or 25 hours long.
  return Math.round((expiry.getTime() - today.getTime()) / DAY_MS);
}

const EXPIRY_TONE = { warning: 'warning', expired: 'danger' } as const;
const STATUS_TONE = { Disabled: 'danger' } as const;

function ExpiryBadge({ expiryDate }: { expiryDate: string }) {
  const { t } = useTranslation('common');
  const days = daysUntil(expiryDate, new Date());
  if (days === null || days > WARN_DAYS) return null;
  if (days < 0) {
    return <StatusBadge status="expired" tone={EXPIRY_TONE} label={t('companyOverview.expired')} />;
  }
  const label =
    days === 0
      ? t('companyOverview.expiresToday')
      : t('companyOverview.expiresIn', { count: days, days: formatNumber(days) });
  return <StatusBadge status="warning" tone={EXPIRY_TONE} label={label} />;
}

function seatsText(t: (key: string, options?: Record<string, unknown>) => string, app: CompanyApp) {
  return app.maxUsers === null
    ? t('companyOverview.seatsUnlimited', { used: formatNumber(app.seatsUsed) })
    : t('companyOverview.seats', {
        used: formatNumber(app.seatsUsed),
        max: formatNumber(app.maxUsers),
      });
}

export interface AppsSummaryProps {
  apps: CompanyApp[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}

/** A compact list of the company's apps: name, seats and expiry. */
export function AppsSummary({ apps, loading, failed, onRetry }: AppsSummaryProps) {
  const { t } = useTranslation('common');
  let content: React.ReactNode;
  if (loading) {
    content = <Skeleton className="h-16 w-full" />;
  } else if (failed || !apps) {
    content = (
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span>{t('companyOverview.appsFailed')}</span>
        <button
          type="button"
          className="text-primary underline-offset-4 hover:underline"
          onClick={onRetry}
        >
          {t('actions.retry')}
        </button>
      </div>
    );
  } else if (apps.length === 0) {
    content = <p className="text-sm text-muted-foreground">{t('companyOverview.noApps')}</p>;
  } else {
    content = (
      <ul className="grid divide-y">
        {apps.map((app) => (
          <li key={app.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="grid gap-0.5">
              <span className="font-medium text-foreground">{app.appName}</span>
              <span className="text-sm text-muted-foreground">
                {seatsText(t, app)} ·{' '}
                {app.expiryDate
                  ? t('companyOverview.expires', { date: formatDate(app.expiryDate) })
                  : t('companyOverview.noExpiry')}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {app.status === 'Disabled' ? (
                <StatusBadge
                  status="Disabled"
                  tone={STATUS_TONE}
                  label={t('companyOverview.disabled')}
                  title={app.statusReason ?? undefined}
                />
              ) : null}
              {app.expiryDate ? <ExpiryBadge expiryDate={app.expiryDate} /> : null}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-2">
        <h2 className="text-lg font-semibold">{t('companyOverview.appsTitle')}</h2>
        {content}
      </CardContent>
    </Card>
  );
}
