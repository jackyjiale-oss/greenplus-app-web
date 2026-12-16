import { useTranslation } from 'react-i18next';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { MASKED_VALUE } from '../constants';
import type { FieldChanges } from '../types';

export interface ChangesTableProps {
  changes: FieldChanges;
}

/** A field's side as text: a string as it is, anything else as JSON. The API's mask is never shown. */
function useDisplay() {
  const { t } = useTranslation('audit');
  return (present: boolean, value: unknown): string => {
    if (!present) return t('changes.none');
    if (value === MASKED_VALUE) return t('changes.hidden');
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  };
}

/** One entry's field changes: the field, what it was and what it became. */
export function ChangesTable({ changes }: ChangesTableProps) {
  const { t } = useTranslation('audit');
  const display = useDisplay();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('changes.field')}</TableHead>
          <TableHead>{t('changes.before')}</TableHead>
          <TableHead>{t('changes.after')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Object.entries(changes).map(([field, change]) => (
          <TableRow key={field}>
            <TableCell className="font-medium">{field}</TableCell>
            <TableCell>{display('old' in change, change.old)}</TableCell>
            <TableCell>{display('new' in change, change.new)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
