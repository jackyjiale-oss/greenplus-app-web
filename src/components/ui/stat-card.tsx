import { Link } from 'react-router';

import { formatNumber } from '@/lib/format';

import { Card, CardContent } from './card';

export interface StatCardProps {
  label: string;
  value: number | string;
  /** Makes the whole card a link. */
  to?: string;
}

/** A dashboard figure with its label. */
export function StatCard({ label, value, to }: StatCardProps) {
  const shown = typeof value === 'number' ? formatNumber(value) : value;
  const body = (
    <Card
      data-slot="stat-card"
      className="gap-1 py-4 transition-colors group-hover/stat:bg-accent group-focus-visible/stat:ring-3 group-focus-visible/stat:ring-ring"
    >
      <CardContent className="grid gap-1">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="text-2xl font-semibold text-foreground">{shown}</span>
      </CardContent>
    </Card>
  );

  if (!to) return body;
  return (
    <Link to={to} className="group/stat block rounded-xl outline-none">
      {body}
    </Link>
  );
}
