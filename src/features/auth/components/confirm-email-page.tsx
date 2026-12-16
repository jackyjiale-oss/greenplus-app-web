import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { useConfirmEmail } from '@/api/generated/endpoints/auth/auth';
import { CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { paths } from '@/config/paths';
import { getErrorMessage } from '@/core/api';

import { InvalidLink, SignInLinks } from './sign-in-links';

/**
 * `/confirm-email?token=…`: confirms the address on arrival, once (a ref guards StrictMode's second
 * effect), then drops the token from the URL.
 */
export function ConfirmEmailPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const confirmEmail = useConfirmEmail({
    // The variables hold the e-mail token: do not keep them in the MutationCache.
    mutation: { meta: { silent: true }, gcTime: 0 },
  });
  const { mutate, status, error } = confirmEmail;
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !token) return;
    started.current = true;
    mutate({ data: { token } });
  }, [token, mutate]);

  const settled = status === 'success' || status === 'error';
  useEffect(() => {
    if (settled) void navigate(paths.public.confirmEmail(), { replace: true });
  }, [settled, navigate]);

  if (status === 'idle' && !token) return <InvalidLink />;

  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t('public.confirm.title')}</h1>
        </CardTitle>
        <CardDescription>{t('public.confirm.description')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {status === 'success' ? (
          <p role="status" className="text-sm">
            {t('public.confirm.success')}
          </p>
        ) : status === 'error' ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(error)}
          </p>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm">
            <Spinner aria-hidden="true" />
            {t('public.confirm.pending')}
          </p>
        )}
        {settled ? <SignInLinks /> : null}
      </CardContent>
    </>
  );
}
