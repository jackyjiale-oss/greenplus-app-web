import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';

import { Button } from './button';

export interface SecretRevealOnceProps {
  label: string;
  /** One value, or several (one line each, copied joined with newlines). */
  secret: string | string[];
}

/** A secret the server will not show again. Never logs the value. */
export function SecretRevealOnce({ label, secret }: SecretRevealOnceProps) {
  const { t } = useTranslation();
  const { copied, copy } = useCopyToClipboard();
  const labelId = useId();
  const lines = Array.isArray(secret) ? secret : [secret];

  return (
    <div data-slot="secret-reveal-once" className="grid gap-2">
      <p id={labelId} className="text-sm font-medium text-foreground">
        {label}
      </p>
      <div className="flex items-start gap-2">
        <div
          role="group"
          aria-labelledby={labelId}
          className="min-w-0 flex-1 rounded-md border border-input bg-muted px-3 py-2 font-mono text-sm break-all text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
        >
          {lines.map((line, index) => (
            <div key={`${String(index)}-${line}`}>{line}</div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          aria-label={t('widgets.copyLabel', { label })}
          onClick={() => {
            void copy(lines.join('\n'));
          }}
        >
          {t('widgets.copy')}
        </Button>
      </div>
      <p role="status" className="min-h-5 text-sm text-success">
        {copied ? t('widgets.copied') : ''}
      </p>
      <p className="text-sm text-muted-foreground">{t('widgets.secretWarning')}</p>
    </div>
  );
}
