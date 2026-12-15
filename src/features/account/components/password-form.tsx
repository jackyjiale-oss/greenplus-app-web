import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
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
import { applyServerErrors, getErrorMessage } from '@/core/api';
import { notify } from '@/core/notify';

import { useChangePassword } from '../api/profile';
import { passwordFormSchema, type PasswordFormValues } from '../schemas/account';

const EMPTY: PasswordFormValues = { currentPassword: '', newPassword: '', confirmPassword: '' };

/**
 * The password tab. A wrong current password comes back as a 400 whose field errors land on the field;
 * a `auth.step_up_required` answer is handled by the global step-up dialog, which retries the request.
 */
export function PasswordForm() {
  const { t } = useTranslation('account');
  const changePassword = useChangePassword();
  const form = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: EMPTY,
  });
  const serverError = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    form.clearErrors('root');
    try {
      await changePassword.mutateAsync({ currentPassword, newPassword });
      form.reset(EMPTY);
      notify.success(t('password.changed'));
    } catch (error) {
      if (!applyServerErrors(form, error)) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
    }
  });

  return (
    <Form {...form}>
      <form noValidate className="grid max-w-xl gap-4" onSubmit={submit}>
        {serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {serverError}
          </p>
        ) : null}
        <FormField
          control={form.control}
          name="currentPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('password.current')}</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="newPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('password.new')}</FormLabel>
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
              <FormLabel>{t('password.confirm')}</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="justify-self-start" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
          {t('password.submit')}
        </Button>
      </form>
    </Form>
  );
}
