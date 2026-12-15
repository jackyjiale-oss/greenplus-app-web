import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Spinner } from '@/components/ui/spinner';
import { applyServerErrors, getErrorMessage } from '@/core/api';
import { i18n } from '@/core/i18n';

import { stepUpController } from './step-up-controller';
import type { AuthStrategy, StepUpInput } from './types';

const METHODS = ['password', 'code', 'recoveryCode'] as const;
type Method = (typeof METHODS)[number];

/** The method picked, and the one credential it needs: the password, a 6-digit code or a recovery code. */
const stepUpSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('password'), value: z.string().min(1) }),
  z.object({
    method: z.literal('code'),
    value: z.string().regex(/^\d{6}$/, { error: () => i18n.t('stepUp.invalidCode') }),
  }),
  z.object({ method: z.literal('recoveryCode'), value: z.string().trim().min(1) }),
]);

type StepUpValues = z.input<typeof stepUpSchema>;
type StepUpOutput = z.output<typeof stepUpSchema>;

const DEFAULT_VALUES: StepUpValues = { method: 'password', value: '' };

const toInput = ({ method, value }: StepUpOutput): StepUpInput => {
  switch (method) {
    case 'password':
      return { password: value };
    case 'code':
      return { code: value };
    case 'recoveryCode':
      return { recoveryCode: value };
  }
};

// Arrows, not the methods themselves: they are read off the controller, and stay one function each.
const subscribe = (listener: () => void) => stepUpController.subscribe(listener);
const isStepUpOpen = () => stepUpController.isOpen();

const isMethod = (value: string): value is Method => (METHODS as readonly string[]).includes(value);

interface StepUpDialogProps {
  /** Proves the identity; the dialog resolves the step-up once it succeeds. */
  strategy: AuthStrategy;
}

/**
 * Asks the user to confirm who they are when the API wants a recent step-up (docs/auth.md, "Step-up").
 * Open while `stepUpController` has a step-up waiting; `AuthProvider` renders it once. Closing it by any
 * route other than success (Cancel, Escape, the close button) cancels the step-up.
 */
export function StepUpDialog({ strategy }: StepUpDialogProps) {
  const { t } = useTranslation();
  const open = useSyncExternalStore(subscribe, isStepUpOpen);
  const valueRef = useRef<HTMLInputElement>(null);
  const form = useForm<StepUpValues, unknown, StepUpOutput>({
    resolver: zodResolver(stepUpSchema),
    defaultValues: DEFAULT_VALUES,
  });
  const method = form.watch('method');

  // After a success or a cancel the next step-up starts empty, with Password selected.
  const { reset } = form;
  useEffect(() => {
    if (!open) reset(DEFAULT_VALUES);
  }, [open, reset]);

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await strategy.stepUp(toInput(values));
    } catch (error) {
      // A wrong credential is a 400 with no field errors: it shows under the form. Field errors the form
      // does not have land there too (`applyServerErrors`).
      if (!applyServerErrors(form, error)) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
      return;
    }
    stepUpController.resolve();
  });

  const serverError = form.formState.errors.root?.server?.message;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) stepUpController.cancel();
      }}
    >
      <DialogContent
        onOpenAutoFocus={(event) => {
          // The first field is the one to type in: the password is already the chosen method.
          event.preventDefault();
          valueRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('stepUp.title')}</DialogTitle>
          <DialogDescription>{t('stepUp.description')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate className="grid gap-4" onSubmit={onSubmit}>
            {serverError ? (
              <p role="alert" className="text-sm text-destructive">
                {serverError}
              </p>
            ) : null}
            <FormField
              control={form.control}
              name="method"
              render={({ field }) => (
                <FormItem>
                  <RadioGroup
                    aria-label={t('stepUp.method')}
                    value={field.value}
                    onValueChange={(next) => {
                      if (!isMethod(next)) return;
                      field.onChange(next);
                      form.setValue('value', '');
                      form.clearErrors();
                    }}
                  >
                    {METHODS.map((option) => (
                      <div key={option} className="flex items-center gap-2">
                        <RadioGroupItem value={option} id={`step-up-method-${option}`} />
                        <Label htmlFor={`step-up-method-${option}`}>
                          {t(`stepUp.methods.${option}`)}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t(`stepUp.fields.${method}`)}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      ref={(element) => {
                        field.ref(element);
                        valueRef.current = element;
                      }}
                      type={method === 'password' ? 'password' : 'text'}
                      inputMode={method === 'code' ? 'numeric' : undefined}
                      autoComplete={
                        method === 'password'
                          ? 'current-password'
                          : method === 'code'
                            ? 'one-time-code'
                            : 'off'
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  stepUpController.cancel();
                }}
              >
                {t('stepUp.cancel')}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
                {form.formState.isSubmitting ? t('stepUp.confirming') : t('stepUp.confirm')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
