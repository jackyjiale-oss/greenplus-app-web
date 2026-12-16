import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { TotpSetupResponse } from '@/api/generated/model';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QrCode } from '@/components/ui/qr-code';
import { Spinner } from '@/components/ui/spinner';
import { getErrorMessage, isStepUpCancelled } from '@/core/api';
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';

import { useConfirmTotp } from '../api/mfa';

export interface TotpSetupDialogProps {
  /** The secret and URI live in the parent's state only, and are dropped when the dialog closes. */
  setup: TotpSetupResponse;
  /** Called with the recovery codes once the code is accepted. */
  onConfirmed: (recoveryCodes: string[]) => void;
  onCancel: () => void;
}

/** The secret in groups of four, easier to read aloud and type. */
const grouped = (secret: string) => secret.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');

/** Scan the QR code (or type the secret), then confirm with the first code the app shows. */
export function TotpSetupDialog({ setup, onConfirmed, onCancel }: TotpSetupDialogProps) {
  const { t } = useTranslation('account');
  const confirmTotp = useConfirmTotp();
  const { copied, copy } = useCopyToClipboard();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const submit = async () => {
    setError(null);
    try {
      const result = await confirmTotp.mutateAsync(code.trim());
      onConfirmed(result.recoveryCodes);
    } catch (failure) {
      // The confirmation needs a fresh step-up too; cancelling it leaves the dialog as it was.
      if (!isStepUpCancelled(failure)) setError(getErrorMessage(failure));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('security.setup.title')}</DialogTitle>
          <DialogDescription>{t('security.setup.description')}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="flex justify-center">
            <QrCode value={setup.otpAuthUri} label={t('security.setup.qrLabel')} />
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium text-foreground">{t('security.setup.manualKey')}</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-md bg-muted px-3 py-2 font-mono text-sm break-all">
                {grouped(setup.secret)}
              </code>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void copy(setup.secret).then((ok) => {
                    setCopyFailed(!ok);
                  });
                }}
              >
                {copied ? t('security.setup.copied') : t('security.setup.copy')}
              </Button>
            </div>
            {copyFailed ? (
              <p role="alert" className="text-sm text-destructive">
                {t('security.setup.copyFailed')}
              </p>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="totp-confirm-code">{t('security.setup.code')}</Label>
            <Input
              id="totp-confirm-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setCode(event.target.value);
              }}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              {t('security.setup.cancel')}
            </Button>
            <Button type="submit" disabled={code.trim().length !== 6 || confirmTotp.isPending}>
              {confirmTotp.isPending ? <Spinner aria-hidden="true" /> : null}
              {t('security.setup.confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
