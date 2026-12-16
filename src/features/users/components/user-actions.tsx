import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/core/auth';
import { notify, useConfirm } from '@/core/notify';

import { useUserAction } from '../api/user';
import type { UserDetail } from '../types';

type Confirmed = 'lock' | 'forcePasswordReset' | 'revokeSessions' | 'resetMfa';

/**
 * The account actions in a user page's header. Each shows only to a holder of its permission, and the
 * ones that sign someone out ask first. The API stays the authority: a refusal shows its message (through
 * the shared mutation toast) and nothing changes.
 */
export function UserActions({ user }: { user: UserDetail }) {
  const { t } = useTranslation('users');
  const { hasPermission, user: me } = useAuth();
  const confirm = useConfirm();
  const actions = useUserAction(user.id);
  const isSelf = me?.id === user.id;
  const unlockable = user.status === 'Suspended' || user.isLockedOut;

  /** Runs `act` and reports `done`; the shared mutation toast has shown a refusal. */
  const run = async (act: () => Promise<unknown>, done: string) => {
    try {
      await act();
    } catch {
      return;
    }
    notify.success(done);
  };

  const ask =
    (key: Confirmed, act: () => Promise<unknown>, destructive = true) =>
    async () => {
      const ok = await confirm({
        title: t(`actions.${key}.title`, { name: user.displayName }),
        // Signing yourself out everywhere ends this session too, which the plain text does not say.
        description:
          key === 'revokeSessions' && isSelf
            ? t('actions.revokeSessions.descriptionSelf')
            : t(`actions.${key}.description`),
        confirmLabel: t(`actions.${key}.confirm`),
        destructive,
      });
      if (ok) await run(act, t(`actions.${key}.done`, { name: user.displayName }));
    };

  const hintId = `force-reset-hint-${user.id}`;
  const suspended = user.status === 'Suspended';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasPermission('auth.user.lock') && !unlockable && !isSelf ? (
        <Button
          type="button"
          variant="outline"
          disabled={actions.isPending}
          onClick={() => {
            void ask('lock', actions.lock)();
          }}
        >
          {t('actions.lock.confirm')}
        </Button>
      ) : null}
      {hasPermission('auth.user.lock') && unlockable ? (
        <Button
          type="button"
          disabled={actions.isPending}
          onClick={() => {
            void run(actions.unlock, t('actions.unlock.done', { name: user.displayName }));
          }}
        >
          {t('actions.unlock.confirm')}
        </Button>
      ) : null}
      {hasPermission('auth.user.reset_password') ? (
        <>
          <Button
            type="button"
            variant="outline"
            disabled={actions.isPending || suspended}
            aria-describedby={suspended ? hintId : undefined}
            onClick={() => {
              void ask('forcePasswordReset', actions.forcePasswordReset, false)();
            }}
          >
            {t('actions.forcePasswordReset.confirm')}
          </Button>
          {suspended ? (
            <span id={hintId} className="text-sm text-muted-foreground">
              {t('actions.forcePasswordReset.suspended')}
            </span>
          ) : null}
        </>
      ) : null}
      {hasPermission('auth.user.revoke_sessions') ? (
        <Button
          type="button"
          variant="outline"
          disabled={actions.isPending}
          onClick={() => {
            void ask('revokeSessions', actions.revokeSessions)();
          }}
        >
          {t('actions.revokeSessions.confirm')}
        </Button>
      ) : null}
      {hasPermission('auth.user.reset_mfa') && user.mfaEnabled && !isSelf ? (
        <Button
          type="button"
          variant="outline"
          disabled={actions.isPending}
          onClick={() => {
            void ask('resetMfa', actions.resetMfa)();
          }}
        >
          {t('actions.resetMfa.confirm')}
        </Button>
      ) : null}
    </div>
  );
}
