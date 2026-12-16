import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SecretRevealOnce } from '@/components/ui/secret-reveal-once';

export interface SecretDialogProps {
  secret: string;
  clientId: string;
  /** Called by Done only. The caller resets the mutation that holds the secret and unmounts this. */
  onClose: () => void;
}

/**
 * Shows a new secret once. Only **Done** closes it: Escape, the overlay and the corner button do
 * not, so the secret is never dropped by a stray click before it is copied.
 */
export function SecretDialog({ secret, clientId, onClose }: SecretDialogProps) {
  const { t } = useTranslation('serviceClients');
  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('secret.title')}</DialogTitle>
          <DialogDescription>{t('secret.description')}</DialogDescription>
        </DialogHeader>
        <SecretRevealOnce label={t('secret.label', { clientId })} secret={secret} />
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('secret.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
