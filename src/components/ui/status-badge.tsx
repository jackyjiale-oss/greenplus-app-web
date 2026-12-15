import { Badge } from './badge';

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

const VARIANT = {
  success: 'success',
  warning: 'warning',
  danger: 'destructive',
  neutral: 'secondary',
} as const;

export interface StatusBadgeProps extends Omit<
  React.ComponentProps<typeof Badge>,
  'variant' | 'tone'
> {
  status: string;
  /** The tone of each status. A status that is not listed is neutral. */
  tone: Record<string, StatusTone>;
  /** The translated text to show. */
  label: string;
}

function toneOf(tone: Record<string, StatusTone>, status: string): StatusTone {
  return (Object.keys(tone).includes(status) ? tone[status] : undefined) ?? 'neutral';
}

/** A Badge whose colour comes from the status, through a tone map. */
export function StatusBadge({ status, tone, label, ...props }: StatusBadgeProps) {
  return (
    <Badge data-status={status} {...props} variant={VARIANT[toneOf(tone, status)]}>
      {label}
    </Badge>
  );
}
