import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

/** A refusal shown inside a dialog. */
export function FormError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

/** The "changed since you opened it" notice with its Reload button. */
export function StaleBanner({
  message,
  onReload,
}: {
  message: string | undefined;
  onReload: () => void;
}) {
  const { t } = useTranslation('companies');
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-md border border-destructive p-3 text-sm text-destructive"
    >
      <span>{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={onReload}>
        {t('edit.reload')}
      </Button>
    </div>
  );
}
