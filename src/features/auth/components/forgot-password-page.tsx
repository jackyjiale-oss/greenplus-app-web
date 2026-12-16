import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useForgotPassword } from '@/api/generated/endpoints/auth/auth';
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
import { getErrorMessage, toAppError } from '@/core/api';

import { type ForgotPasswordValues, forgotPasswordSchema } from '../schemas/public';

/**
 * `/forgot-password`: asks for an email and always answers with the same neutral message, so the page never
 * reveals whether an account exists. Only a failure that says nothing about the account (no connection, a
 * server error) shows an error.
 */
export function ForgotPasswordPage() {
  const { t } = useTranslation('auth');
  const [sent, setSent] = useState(false);
  const forgotPassword = useForgotPassword({
    // The variables hold the e-mail address: do not keep them in the MutationCache.
    mutation: { meta: { silent: true }, gcTime: 0 },
  });
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await forgotPassword.mutateAsync({ data: values });
      setSent(true);
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status === 400) {
        setSent(true);
        return;
      }
      form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
    }
  });

  const serverError = form.formState.errors.root?.server?.message;

  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t('public.forgot.title')}</h1>
        </CardTitle>
        <CardDescription>{t('public.forgot.description')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {sent ? (
          <p role="status" className="text-sm">
            {t('public.forgot.sent')}
          </p>
        ) : (
          <Form {...form}>
            <form noValidate className="grid gap-4" onSubmit={submit}>
              {serverError ? (
                <p role="alert" className="text-sm text-destructive">
                  {serverError}
                </p>
              ) : null}
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('public.forgot.email')}</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
                {t('public.forgot.submit')}
              </Button>
            </form>
          </Form>
        )}
        <Link
          to={paths.company.login()}
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          {t('public.backToSignIn')}
        </Link>
      </CardContent>
    </>
  );
}
