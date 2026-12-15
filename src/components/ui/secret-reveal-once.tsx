import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';

import { Button } from './button';
import { Textarea } from './textarea';

export interface SecretRevealOnceProps {
  label: string;
  /** One value, or several (one line each, copied joined with newlines). */
  secret: string | string[];
}

/** A secret the server will not show again. Never logs the value. */
export function SecretRevealOnce({ label, secret }: SecretRevealOnceProps) {
  const { t } = useTranslation();
  const { copied, copy } = useCopyToClipboard();
  const [failed, setFailed] = useState(false);
  const labelId = useId();
  const lines = Array.isArray(secret) ? secret : [secret];

  return (
    <div data-slot="secret-reveal-once" className="grid gap-2">
      <p id={labelId} className="text-sm font-medium text-foreground">
        {label}
      </p>
      <div className="flex items-start gap-2">
        <Textarea
          readOnly
          rows={lines.length}
          aria-labelledby={labelId}
          value={lines.join('\n')}
          className="min-w-0 flex-1 resize-none bg-muted font-mono text-sm break-all"
        />
        <Button
          type="button"
          variant="outline"
          aria-label={t('widgets.copyLabel', { label })}
          onClick={() => {
            void copy(lines.join('\n')).then((ok) => {
              setFailed(!ok);
            });
          }}
        >
          {t('widgets.copy')}
        </Button>
      </div>
      <p role="status" className="min-h-5 text-sm text-success">
        {copied ? t('widgets.copied') : ''}
      </p>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('widgets.copyFailed')}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{t('widgets.secretWarning')}</p>
    </div>
  );
}
