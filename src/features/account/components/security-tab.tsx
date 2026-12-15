import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { MfaMethodResponse, TotpSetupResponse } from '@/api/generated/model';
import { QueryState } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { StatusBadge } from '@/components/ui/status-badge';
import { useConfirm } from '@/core/notify';
import { formatDateTime } from '@/lib/format';

import { RecoveryCodesDialog } from './recovery-codes-dialog';
import { TotpSetupDialog } from './totp-setup-dialog';
import {
  mfaMethodsQueryOptions,
  useRegenerateRecoveryCodes,
  useRemoveMfaMethod,
  useSetUpTotp,
} from '../api/mfa';

const TYPE_LABEL_KEYS = { Totp: 'security.type.totp' } as const;

const STATUS_TONE = { confirmed: 'success', unconfirmed: 'warning' } as const;

/**
 * The security tab: the MFA methods, authenticator setup, removal and recovery codes. Setup, removal and
 * regeneration need a fresh step-up; the global dialog asks for it and retries the request. The secret and
 * the recovery codes live in this component's state only, and are dropped when their dialog closes.
 */
export function SecurityTab() {
  const { t } = useTranslation('account');
  const confirm = useConfirm();
  const query = useQuery(mfaMethodsQueryOptions());
  const setUp = useSetUpTotp();
  const remove = useRemoveMfaMethod();
  const regenerate = useRegenerateRecoveryCodes();
  const [setup, setSetup] = useState<TotpSetupResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const typeLabel = (type: string) =>
    type in TYPE_LABEL_KEYS
      ? t(TYPE_LABEL_KEYS[type as keyof typeof TYPE_LABEL_KEYS])
      : t('security.type.other');

  const startSetup = () => {
    setUp.mutate(undefined, { onSuccess: setSetup });
  };

  const removeMethod = async (method: MfaMethodResponse) => {
    const ok = await confirm({
      title: t('security.remove.title'),
      description: method.confirmed
        ? t('security.remove.description')
        : t('security.remove.descriptionUnconfirmed'),
      confirmLabel: t('security.remove.confirm'),
      destructive: true,
    });
    if (ok) remove.mutate(method.id);
  };

  const regenerateCodes = async () => {
    const ok = await confirm({
      title: t('security.regenerate.title'),
      description: t('security.regenerate.description'),
      confirmLabel: t('security.regenerate.confirm'),
      destructive: true,
    });
    if (ok)
      regenerate.mutate(undefined, {
        onSuccess: (result) => {
          setRecoveryCodes(result.recoveryCodes);
        },
      });
  };

  return (
    <section className="grid max-w-2xl gap-6">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">{t('security.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('security.description')}</p>
      </div>
      <QueryState query={query} isEmpty={() => false}>
        {(data) => (
          <div className="grid gap-4">
            {data.methods.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('security.none')}</p>
            ) : (
              <ul className="grid gap-3">
                {data.methods.map((method) => (
                  <li
                    key={method.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
                  >
                    <div className="grid gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{typeLabel(method.type)}</span>
                        <StatusBadge
                          status={method.confirmed ? 'confirmed' : 'unconfirmed'}
                          tone={STATUS_TONE}
                          label={
                            method.confirmed
                              ? t('security.status.confirmed')
                              : t('security.status.unconfirmed')
                          }
                        />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {method.lastUsedAt
                          ? t('security.lastUsed', { when: formatDateTime(method.lastUsedAt) })
                          : t('security.neverUsed')}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={remove.isPending}
                      aria-label={t('security.remove.label', { name: typeLabel(method.type) })}
                      onClick={() => {
                        void removeMethod(method);
                      }}
                    >
                      {t('security.remove.button')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={setUp.isPending} onClick={startSetup}>
                {setUp.isPending ? <Spinner aria-hidden="true" /> : null}
                {t('security.setUp')}
              </Button>
              {data.enabled ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={regenerate.isPending}
                  onClick={() => {
                    void regenerateCodes();
                  }}
                >
                  {t('security.regenerate.button')}
                </Button>
              ) : null}
            </div>
            {data.enabled ? (
              <p className="text-sm text-muted-foreground">
                {t('security.recoveryRemaining', { count: Number(data.recoveryCodesRemaining) })}
              </p>
            ) : null}
          </div>
        )}
      </QueryState>
      {setup ? (
        <TotpSetupDialog
          setup={setup}
          onCancel={() => {
            setUp.reset();
            setSetup(null);
          }}
          onConfirmed={(codes) => {
            setUp.reset();
            setSetup(null);
            setRecoveryCodes(codes);
          }}
        />
      ) : null}
      {recoveryCodes ? (
        <RecoveryCodesDialog
          codes={recoveryCodes}
          onDone={() => {
            regenerate.reset();
            setRecoveryCodes(null);
          }}
        />
      ) : null}
    </section>
  );
}
