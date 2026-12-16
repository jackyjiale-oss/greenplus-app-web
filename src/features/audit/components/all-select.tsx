import { useTranslation } from 'react-i18next';

import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/cn';

const ALL = 'all';

export interface AllSelectProps {
  id: string;
  label: string;
  /** The chosen option, or undefined for "All". */
  value: string | undefined;
  options: readonly { value: string; label: string }[];
  /** Called with the chosen option, or `null` for "All". */
  onChange: (value: string | null) => void;
  className?: string;
}

/** A filter select whose first choice is "All" (no filter). */
export function AllSelect({ id, label, value, options, onChange, className }: AllSelectProps) {
  const { t } = useTranslation('audit');
  return (
    <div className={cn('grid min-w-44 gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value ?? ALL}
        onValueChange={(next) => {
          onChange(next === ALL ? null : next);
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
