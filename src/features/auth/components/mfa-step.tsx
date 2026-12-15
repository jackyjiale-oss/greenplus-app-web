import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import type { MfaMethod } from '@/core/auth';

import { type MfaFormOutput, type MfaFormValues, mfaSchema } from '../schemas/login';

interface MfaStepProps {
  /** The second factors the API offers for this sign-in. */
  methods: readonly MfaMethod[];
  /** Rejects with the API's error when the code is wrong: the step shows it and stays. */
  onSubmit: (values: MfaFormOutput) => Promise<void>;
  onBack: () => void;
}

/** The second sign-in step: an authenticator code, or a recovery code, and "Remember this device". */
export function MfaStep({ methods, onSubmit, onBack }: MfaStepProps) {
  const { t } = useTranslation('auth');
  const canUseCode = methods.includes('totp');
  const canUseRecovery = methods.includes('recovery_code');
  const form = useForm<MfaFormValues, unknown, MfaFormOutput>({
    resolver: zodResolver(mfaSchema),
    defaultValues: {
      mode: canUseCode || !canUseRecovery ? 'code' : 'recoveryCode',
      value: '',
      rememberDevice: false,
    },
  });
  const mode = form.watch('mode');
  const isCode = mode === 'code';

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await onSubmit(values);
    } catch (error) {
      // A wrong code is a plain 401/400: it shows in the step, which stays so the user can try again.
      if (!applyServerErrors(form, error)) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
    }
  });

  const switchMode = () => {
    form.reset({
      mode: isCode ? 'recoveryCode' : 'code',
      value: '',
      rememberDevice: form.getValues('rememberDevice'),
    });
  };

  const serverError = form.formState.errors.root?.server?.message;

  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t('mfa.title')}</h1>
        </CardTitle>
        <CardDescription>
          {t(isCode ? 'mfa.description' : 'mfa.recoveryDescription')}
        </CardDescription>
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
              name="value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t(isCode ? 'mfa.code' : 'mfa.recoveryCode')}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      // The field is one input for both modes: a new key gives each mode a fresh one.
                      key={mode}
                      // eslint-disable-next-line jsx-a11y/no-autofocus -- the step has one field to type in
                      autoFocus
                      inputMode={isCode ? 'numeric' : undefined}
                      autoComplete={isCode ? 'one-time-code' : 'off'}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="rememberDevice"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        field.onChange(checked === true);
                      }}
                    />
                  </FormControl>
                  <FormLabel>{t('mfa.rememberDevice')}</FormLabel>
                </FormItem>
              )}
            />
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
              {t('mfa.verify')}
            </Button>
          </form>
        </Form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {canUseCode && canUseRecovery ? (
            <Button type="button" variant="link" className="h-auto p-0" onClick={switchMode}>
              {t(isCode ? 'mfa.useRecoveryCode' : 'mfa.useAuthenticatorCode')}
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" variant="ghost" onClick={onBack}>
            {t('mfa.back')}
          </Button>
        </div>
      </CardContent>
    </>
  );
}
