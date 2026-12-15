import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo } from 'react';

import { PageLoader } from '@/components/feedback';
import type { Permission } from '@/config/permissions';
import { isAppError, registerHttpAuth, toAppError } from '@/core/api';
import { i18n } from '@/core/i18n';
import { logger } from '@/core/logger';
import { notify } from '@/core/notify';
import { sessionStore } from '@/core/storage';
import {
  type SessionEndReason,
  type SessionUser,
  useSessionEndReason,
  useSessionStatus,
  useSessionStore,
  useSessionUser,
} from '@/stores/session-store';

import { AuthContext, type AuthContextValue } from './auth-context';
import { stepUpController } from './step-up-controller';
import { StepUpDialog } from './step-up-dialog';
import { authStrategy } from './strategy';
import { clearTokens, forgetAccessToken } from './token-store';
import type { AuthStrategy, LoginCredentials, MfaInput } from './types';

interface AuthProviderProps {
  children: ReactNode;
  /** Defaults to the app's strategy; tests and stories can pass another. */
  strategy?: AuthStrategy;
}

/** Owns the session (spec §7.2): bootstraps it, wires the HTTP layer, logs in and out. */
export function AuthProvider({ children, strategy = authStrategy }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const user = useSessionUser();
  const status = useSessionStatus();
  const endReason = useSessionEndReason();

  // Everything tied to the signed-in user goes when the session ends, the tokens included. Concurrent
  // requests that fail together each report the expiry, so a second call finds the session already gone
  // and does nothing.
  const endSession = useCallback(
    (reason?: SessionEndReason) => {
      if (useSessionStore.getState().status === 'anonymous') return;
      stepUpController.cancel(); // requests held for a step-up fail: there is no session to step up
      useSessionStore.getState().clear(reason);
      queryClient.clear();
      sessionStore.clear();
      clearTokens();
      logger.setUser(null);
    },
    [queryClient],
  );

  useEffect(() => {
    const unregister = registerHttpAuth({
      // Arrows, not `strategy.prepareRequest`: a class-based strategy's methods need their `this`.
      prepareRequest: (config) => strategy.prepareRequest(config),
      refresh: () => strategy.refresh(),
      // Signed in elsewhere is worth telling apart (the login page says so); anything else expired.
      onSessionExpired: (cause) => {
        endSession(cause.code === 'auth.session_replaced' ? 'replaced' : 'expired');
      },
      // The step-up dialog proves the identity through `strategy.stepUp` (which keeps the new access
      // token) and then resolves the request; the HTTP layer retries the held requests after it.
      stepUp: () => stepUpController.request(),
    });
    return () => {
      unregister();
      // Requests held for a step-up fail rather than hang once nobody can answer it (unmount, hot reload).
      stepUpController.cancel();
    };
  }, [strategy, endSession]);

  // The in-memory access token belongs to the mounted provider: it goes when the provider unmounts (a
  // test's cleanup, a hot reload), so it cannot leak into the next mount. The refresh token stays and
  // renews it then. Only the access token: StrictMode's mount-unmount-mount must not end the session.
  useEffect(() => forgetAccessToken, []);

  // Bootstrap: is somebody already signed in (the refresh token in sessionStorage survives reloads)?
  useEffect(() => {
    let cancelled = false;
    // Nobody is signed in. When the HTTP layer already ended the stored session during the bootstrap (it
    // was replaced or revoked), the store says why, and that reason must stay for the login page.
    const settleSignedOut = () => {
      if (useSessionStore.getState().status !== 'anonymous') useSessionStore.getState().clear();
    };
    strategy
      .fetchCurrentUser()
      .then((current) => {
        if (cancelled) return;
        if (current) {
          useSessionStore.getState().setUser(current);
          logger.setUser(current.id);
        } else {
          settleSignedOut();
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // `toAppError`, never the raw error: a raw one (say an Axios error) carries the request.
        logger.error('Could not restore the session', { error: toAppError(error) });
        settleSignedOut();
      });
    return () => {
      cancelled = true;
    };
  }, [strategy]);

  const startSession = useCallback(
    (signedIn: SessionUser) => {
      queryClient.clear(); // nothing cached from a previous user may leak into this session
      useSessionStore.getState().setUser(signedIn);
      logger.setUser(signedIn.id);
    },
    [queryClient],
  );

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const outcome = await strategy.login(credentials);
      // An MFA challenge is no session yet: the user stays signed out until verifyMfa.
      if (outcome.kind === 'signed-in') startSession(outcome.user);
      return outcome;
    },
    [strategy, startSession],
  );

  const verifyMfa = useCallback(
    async (input: MfaInput) => {
      const signedIn = await strategy.verifyMfa(input);
      startSession(signedIn);
      return signedIn;
    },
    [strategy, startSession],
  );

  // The same user with fresh details (a profile change): the cached data stays theirs.
  const refreshUser = useCallback(async () => {
    const current = await strategy.fetchCurrentUser();
    if (current) useSessionStore.getState().setUser(current);
    else endSession('expired');
  }, [strategy, endSession]);

  const logout = useCallback(async () => {
    try {
      await strategy.logout();
    } catch (error) {
      // The server could not be told, but this browser must still forget the user. `toAppError`, never
      // the raw error: an Axios error carries the request.
      logger.warn('Sign-out request failed; the local session was cleared anyway', {
        error: toAppError(error),
      });
      // A 401 means the session could not be renewed: it is already over on the server, nothing to say.
      // Otherwise the tokens are forgotten here, but the server may not have ended the session: say so,
      // and keep the notice until the user closes it (it is the only sign the session may outlive this).
      if (!isAppError(error) || error.status !== 401) {
        notify.warning(i18n.t('auth.signOutIncomplete'), {
          duration: Infinity,
          action: { label: i18n.t('actions.close'), onClick: () => undefined },
        });
      }
    } finally {
      endSession('signed-out');
      // The HTTP layer may have ended the session as expired while the logout waited for a refresh;
      // the user still asked to sign out, and that is what the next screen should say. Never over
      // `replaced`: "this account signed in somewhere else" is a security signal the user must see.
      const { endReason } = useSessionStore.getState();
      if (endReason === 'expired' || endReason === null) {
        useSessionStore.getState().clear('signed-out');
      }
    }
  }, [strategy, endSession]);

  const hasPermission = useCallback(
    (permission: Permission) => user?.permissions.includes(permission) ?? false,
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: status === 'authenticated',
      isLoading: status === 'unknown',
      endReason,
      login,
      verifyMfa,
      refreshUser,
      logout,
      hasPermission,
    }),
    [user, status, endReason, login, verifyMfa, refreshUser, logout, hasPermission],
  );

  if (status === 'unknown') return <PageLoader variant="page" />;
  return (
    <AuthContext value={value}>
      {children}
      <StepUpDialog strategy={strategy} />
    </AuthContext>
  );
}
