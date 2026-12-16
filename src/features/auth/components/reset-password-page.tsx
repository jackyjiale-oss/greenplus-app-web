import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { useResetPassword } from '@/api/generated/endpoints/auth/auth';
import { Button } from '@/components/ui/button';
import { CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { paths } from '@/config/paths';
import { applyServerErrors, getErrorMessage } from '@/core/api';

import { InvalidLink, SignInLinks } from './sign-in-links';
import { type ResetPasswordValues, resetPasswordSchema } from '../schemas/public';

/**
 * `/reset-password?token=…`: sets a password from the emailed link (a reset, or an admin-created
 * account's first password). On success the token leaves the URL and the page shows its success state
 * from component state, so a reload or a shared screenshot of the address bar does not keep the token.
 */
export function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [done, setDone] = useState(false);
  const resetPassword = useResetPassword({
    // The variables hold the reset token and the plaintext new password: do not keep them in the MutationCache.
    mutation: { meta: { silent: true }, gcTime: 0 },
  });
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    if (!token) return;
    form.clearErrors('root');
    try {
      await resetPassword.mutateAsync({ data: { token, newPassword: values.newPassword } });
    } catch (error) {
      if (!applyServerErrors(form, error)) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
      return;
    }
    setDone(true);
    void navigate(paths.public.resetPassword(), { replace: true });
  });

  if (done) {
    return (
      <>
        <CardHeader>
          <CardTitle>
            <h1>{t('public.reset.title')}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p role="status" className="text-sm">
            {t('public.reset.success')}
          </p>
          <SignInLinks />
        </CardContent>
      </>
    );
  }
  if (!token) return <InvalidLink />;

  const serverError = form.formState.errors.root?.server?.message;

  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t('public.reset.title')}</h1>
        </CardTitle>
        <CardDescription>{t('public.reset.description')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Form {...form}>
          <form noValidate className="grid gap-4" onSubmit={submit}>
            {serverError ? (
              <p role="alert" className="text-sm text-destructive">
                {serverError}
              </p>
            ) : null}
            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('public.reset.newPassword')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('public.reset.confirmPassword')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
              {t('public.reset.submit')}
            </Button>
          </form>
        </Form>
      </CardContent>
    </>
  );
}
