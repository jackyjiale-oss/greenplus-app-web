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

export interface RecoveryCodesDialogProps {
  /** The codes to show once. Mount the dialog only while the parent holds them, and drop them on close. */
  codes: string[];
  onDone: () => void;
}

/**
 * Shows the recovery codes once. Only the button closes it: Escape, the overlay and the close icon are
 * off, because closing loses the codes for good.
 */
export function RecoveryCodesDialog({ codes, onDone }: RecoveryCodesDialogProps) {
  const { t } = useTranslation('account');
  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
        }}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('security.recovery.title')}</DialogTitle>
          <DialogDescription>{t('security.recovery.description')}</DialogDescription>
        </DialogHeader>
        <SecretRevealOnce label={t('security.recovery.label')} secret={codes} />
        <DialogFooter>
          <Button type="button" onClick={onDone}>
            {t('security.recovery.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
