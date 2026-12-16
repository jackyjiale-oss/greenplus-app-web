import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/core/api';
import { type MfaMethod, useAuth } from '@/core/auth';
import type { SessionUser } from '@/stores/session-store';

import { LoginForm, type LoginPortal } from './login-form';
import { MfaStep } from './mfa-step';
import type { LoginValues, MfaFormOutput } from '../schemas/login';
import { useLoginNoticeStore } from '../stores/login-notice-store';

interface LoginPageProps {
  portal: LoginPortal;
  /**
   * Whether `user` may use this portal. It runs once the user is signed in; `false` (or a rejection)
   * signs them out again and says why. The guest guard, not this page, moves eligible users on.
   */
  checkAccess: (user: SessionUser) => Promise<boolean>;
  demoHint?: ReactNode;
}

interface MfaChallenge {
  challengeToken: string;
  methods: readonly MfaMethod[];
}

/**
 * A portal's sign-in page (spec §7.1): email and password, then the MFA step when the account has one.
 * It never navigates: once the session is set, the portal's guest guard sends the user on.
 */
export function LoginPage({ portal, checkAccess, demoHint }: LoginPageProps) {
  const { t } = useTranslation('auth');
  const { login, verifyMfa, logout, endReason } = useAuth();
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  // Why the last session ended, read once at mount: it goes when the user starts a new sign-in. Only
  // `replaced` (a security signal) and `expired` (revoked, or no longer renewable) are explained; a
  // sign-out, or no session at all, needs no word.
  const [ended, setEnded] = useState(
    endReason === 'replaced' || endReason === 'expired' ? endReason : null,
  );
  const notice = useLoginNoticeStore((state) => state.notice);
  const showNotice = useLoginNoticeStore((state) => state.show);
  const clearNotice = useLoginNoticeStore((state) => state.clear);

  const startAttempt = () => {
    setEnded(null);
    clearNotice();
  };

  /** A signed-in user the portal refuses (or whose access cannot be checked) is signed out again. */
  const finishSignIn = async (user: SessionUser) => {
    try {
      if (await checkAccess(user)) return;
      showNotice({ kind: 'wrong-portal', portal });
    } catch (error) {
      showNotice({ kind: 'error', portal, message: getErrorMessage(error) });
    }
    setChallenge(null);
    await logout();
  };

  const signIn = async (values: LoginValues) => {
    startAttempt();
    const outcome = await login(values);
    if (outcome.kind === 'mfa') {
      setChallenge({ challengeToken: outcome.challengeToken, methods: outcome.methods });
      return;
    }
    await finishSignIn(outcome.user);
  };

  const verify = async (values: MfaFormOutput) => {
    if (!challenge) return;
    startAttempt();
    const user = await verifyMfa({
      challengeToken: challenge.challengeToken,
      ...(values.mode === 'code' ? { code: values.value } : { recoveryCode: values.value }),
      rememberDevice: values.rememberDevice,
    });
    await finishSignIn(user);
  };

  if (challenge) {
    return (
      <MfaStep
        methods={challenge.methods}
        onSubmit={verify}
        onBack={() => {
          setChallenge(null);
        }}
      />
    );
  }

  const refusal = notice?.portal === portal ? notice : null;
  const notices = (
    <>
      {ended === 'replaced' ? (
        <p role="alert" className="text-sm text-destructive">
          {t('login.replaced')}
        </p>
      ) : null}
      {ended === 'expired' ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('login.expired')}
        </p>
      ) : null}
      {refusal ? (
        <p role="alert" className="text-sm text-destructive">
          {refusal.kind === 'error' ? refusal.message : t(`noAccess.${portal}`)}
        </p>
      ) : null}
    </>
  );

  return <LoginForm portal={portal} onSubmit={signIn} notices={notices} demoHint={demoHint} />;
}
