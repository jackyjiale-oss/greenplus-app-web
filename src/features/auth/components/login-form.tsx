import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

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

import { type LoginValues, loginSchema } from '../schemas/login';

export type LoginPortal = 'console' | 'company';

interface LoginFormProps {
  portal: LoginPortal;
  /** Rejects with the API's error when the sign-in fails: the form shows it. */
  onSubmit: (values: LoginValues) => Promise<void>;
  /** Alerts to show above the form (replaced session, refused portal). */
  notices?: ReactNode;
  demoHint?: ReactNode;
}

/** The email and password step: the page's heading, the form, and the links to the other pages. */
export function LoginForm({ portal, onSubmit, notices, demoHint }: LoginFormProps) {
  const { t } = useTranslation('auth');
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await onSubmit(values);
    } catch (error) {
      if (!applyServerErrors(form, error)) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
    } finally {
      // A refused or failed attempt must not leave the password sitting in the field.
      form.resetField('password');
    }
  });

  const serverError = form.formState.errors.root?.server?.message;
  const otherPortal = portal === 'console' ? 'company' : 'console';

  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t(`login.${portal}.title`)}</h1>
        </CardTitle>
        <CardDescription>{t(`login.${portal}.description`)}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Form {...form}>
          <form noValidate className="grid gap-4" onSubmit={submit}>
            {notices}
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
                  <FormLabel>{t('login.email')}</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="username" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('login.password')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="current-password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
              {t('login.submit')}
            </Button>
          </form>
        </Form>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link
            to={paths.public.forgotPassword()}
            className="text-primary underline-offset-4 hover:underline"
          >
            {t('login.forgotPassword')}
          </Link>
          <Link
            to={paths[otherPortal].login()}
            className="text-primary underline-offset-4 hover:underline"
          >
            {t(`login.otherPortal.${otherPortal}`)}
          </Link>
        </div>
        {demoHint ? <p className="text-xs text-muted-foreground">{demoHint}</p> : null}
      </CardContent>
    </>
  );
}
