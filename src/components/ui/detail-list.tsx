import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/cn';

export interface DetailItem {
  label: string;
  value: ReactNode;
}

export interface DetailListProps extends Omit<React.ComponentProps<'dl'>, 'children'> {
  items: DetailItem[];
}

const isEmpty = (value: ReactNode) =>
  value === null || value === undefined || value === '' || value === false;

/** Label and value pairs in a responsive grid. An empty value shows an em dash. */
export function DetailList({ items, className, ...props }: DetailListProps) {
  const { t } = useTranslation();
  return (
    <dl
      data-slot="detail-list"
      className={cn('grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3', className)}
      {...props}
    >
      {items.map((item, index) => (
        <div key={`${String(index)}-${item.label}`} className="grid gap-1">
          <dt className="text-sm text-muted-foreground">{item.label}</dt>
          <dd className="text-sm font-medium break-words text-foreground">
            {isEmpty(item.value) ? t('empty') : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
