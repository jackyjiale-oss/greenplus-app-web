import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { formatISODate } from '@/lib/format';

export interface DateRangeFilterProps {
  /** `yyyy-MM-dd` values, as kept in the URL. */
  from: string | undefined;
  to: string | undefined;
  onChange: (range: { from?: string | null; to?: string | null }) => void;
  /** True when To is earlier than From: the message shows next to To. */
  invalid: boolean;
}

/** A calendar day from `yyyy-MM-dd`, at local midnight (`new Date('2026-12-10')` would be UTC). */
function toDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
}

/** From and To date pickers. They send `yyyy-MM-dd`; a To before From is flagged and the page sends nothing. */
export function DateRangeFilter({ from, to, onChange, invalid }: DateRangeFilterProps) {
  const { t } = useTranslation('audit');
  const id = useId();
  const errorId = `${id}-to-error`;
  return (
    <>
      <div className="grid min-w-44 gap-2">
        <Label htmlFor={`${id}-from`}>{t('filters.from')}</Label>
        <DatePicker
          id={`${id}-from`}
          value={toDate(from)}
          onChange={(date) => {
            onChange({ from: date ? formatISODate(date) : null });
          }}
        />
      </div>
      <div className="grid min-w-44 gap-2">
        <Label htmlFor={`${id}-to`}>{t('filters.to')}</Label>
        <DatePicker
          id={`${id}-to`}
          value={toDate(to)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(date) => {
            onChange({ to: date ? formatISODate(date) : null });
          }}
        />
        {invalid ? (
          <p id={errorId} className="text-sm text-destructive">
            {t('filters.toBeforeFrom')}
          </p>
        ) : null}
      </div>
    </>
  );
}
