import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { getErrorMessage, isStepUpCancelled } from '@/core/api';

import { Button } from './button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from './form';
import { Textarea } from './textarea';

export const REASON_MAX_LENGTH = 500;

const schema = z.object({ reason: z.string().trim().min(1).max(REASON_MAX_LENGTH) });
type Values = z.infer<typeof schema>;

export interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  /** Awaited. A rejection keeps the dialog open and shows its message. */
  onConfirm: (reason: string) => Promise<void>;
}

/** Asks for a reason (required, at most 500 characters) before a consequential action. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: ReasonDialogProps) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  });
  const { isSubmitting } = form.formState;
  const length = form.watch('reason').trim().length;

  useEffect(() => {
    if (!open) {
      form.reset();
      setFailure(undefined);
    }
  }, [open, form]);

  const submit = async ({ reason }: Values) => {
    setFailure(undefined);
    try {
      await onConfirm(reason);
    } catch (error) {
      // A cancelled step-up is the user's choice: the dialog stays open as it was, with no error.
      if (!isStepUpCancelled(error)) setFailure(getErrorMessage(error));
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next);
      }}
    >
      <DialogContent>
        <Form {...form}>
          <form
            noValidate
            onSubmit={(event) => {
              void form.handleSubmit(submit)(event);
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              {description ? (
                <DialogDescription>{description}</DialogDescription>
              ) : (
                <DialogDescription className="sr-only">{title}</DialogDescription>
              )}
            </DialogHeader>
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('widgets.reason.label')}</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={4} />
                  </FormControl>
                  <p className="text-right text-xs text-muted-foreground">
                    {t('widgets.reason.count', { count: length, max: REASON_MAX_LENGTH })}
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
            {failure && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {t('actions.cancel')}
              </Button>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting ? t('widgets.pending') : confirmLabel}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
