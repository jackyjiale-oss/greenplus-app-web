import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { getErrorMessage, isStepUpCancelled } from '@/core/api';
import { notify, useConfirm } from '@/core/notify';

import { useRotateSecret, useServiceClientStatus } from '../api/service-clients';
import type { ServiceClient } from '../types';
import { SecretDialog } from './secret-dialog';

/**
 * One row's actions. Rotate and Disable ask first; Enable runs at once. A new secret lives only in
 * the rotate mutation's result: Done resets it, and so does leaving the page.
 */
export function ServiceClientActions({ client }: { client: ServiceClient }) {
  const { t } = useTranslation('serviceClients');
  const confirm = useConfirm();
  const rotate = useRotateSecret(client.id);
  const status = useServiceClientStatus(client.id);
  const busy = rotate.isPending || status.isPending;

  const { reset } = rotate;
  useEffect(() => reset, [reset]);

  /** Runs `act` and reports `done`; the shared mutation toast has shown a refusal. */
  const run = async (act: () => Promise<unknown>, done: string) => {
    try {
      await act();
    } catch {
      return;
    }
    notify.success(done);
  };

  /** Rotate is silent (no shared toast), so its refusal is shown here. */
  const rotateNow = async () => {
    try {
      await rotate.mutateAsync();
    } catch (error) {
      if (!isStepUpCancelled(error)) notify.error(getErrorMessage(error));
    }
  };

  const ask = async (key: 'rotate' | 'disable', act: () => Promise<unknown>) => {
    const ok = await confirm({
      title: t(`${key}.title`, { clientId: client.clientId }),
      description: t(`${key}.description`),
      confirmLabel: t(`${key}.confirm`),
      destructive: true,
    });
    if (ok) await act();
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => {
          void ask('rotate', rotateNow);
        }}
      >
        {t('rotate.confirm')}
      </Button>
      {client.isActive ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            void ask('disable', () =>
              run(status.disable, t('disable.done', { clientId: client.clientId })),
            );
          }}
        >
          {t('disable.confirm')}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            void run(status.enable, t('enable.done', { clientId: client.clientId }));
          }}
        >
          {t('enable.confirm')}
        </Button>
      )}
      {rotate.data ? (
        <SecretDialog
          secret={rotate.data.secret}
          clientId={rotate.data.clientId}
          onClose={rotate.reset}
        />
      ) : null}
    </div>
  );
}
