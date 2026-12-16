import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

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
import { applyServerErrors, getErrorMessage, isStepUpCancelled } from '@/core/api';
import { notify } from '@/core/notify';

import { useAddMember } from '../api/members';
import {
  ADD_MEMBER_LIMITS,
  addMemberFormSchema,
  type AddMemberFormValues,
} from '../schemas/company-member';

export interface AddMemberDialogProps {
  companyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EMPTY: AddMemberFormValues = { email: '', displayName: '', employeeCode: '' };

/** Adds an app user to the company. A refusal stays in the dialog with what was typed. */
export function AddMemberDialog({ companyId, open, onOpenChange }: AddMemberDialogProps) {
  const { t } = useTranslation('companyMembers');
  const { t: tCommon } = useTranslation();
  const add = useAddMember(companyId);
  const form = useForm<AddMemberFormValues>({
    resolver: zodResolver(addMemberFormSchema),
    defaultValues: EMPTY,
  });
  const { isSubmitting } = form.formState;
  const failure = form.formState.errors.root?.server?.message;

  useEffect(() => {
    if (!open) {
      form.reset(EMPTY);
    }
  }, [open, form]);

  const submit = form.handleSubmit(async ({ email, displayName, employeeCode }) => {
    form.clearErrors('root');
    try {
      await add.mutateAsync({ email, displayName, employeeCode: employeeCode || null });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      if (!applyServerErrors(form, error) || form.formState.errors.root?.server) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
      return;
    }
    form.reset(EMPTY);
    notify.success(t('add.done'));
    onOpenChange(false);
  });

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
              void submit(event);
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle>{t('add.title')}</DialogTitle>
              <DialogDescription>{t('add.description')}</DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.email')}</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.displayName')}</FormLabel>
                  <FormControl>
                    <Input
                      maxLength={ADD_MEMBER_LIMITS.displayName}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="employeeCode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.employeeCode')}</FormLabel>
                  <FormControl>
                    <Input
                      maxLength={ADD_MEMBER_LIMITS.employeeCode}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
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
                {tCommon('actions.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? tCommon('widgets.pending') : t('add.submit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
