import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { paths } from '@/config/paths';
import {
  applyServerErrors,
  getErrorMessage,
  isStepUpCancelled,
  newIdempotencyKey,
  shouldKeepIdempotencyKey,
} from '@/core/api';
import { notify } from '@/core/notify';

import { useCreateCompany } from '../api/companies';
import { createCompanyFormSchema, type CreateCompanyValues } from '../schemas/company';

const EMPTY: CreateCompanyValues = {
  code: '',
  name: '',
  registrationNumber: '',
  email: '',
  phoneNumber: '',
  address: '',
};

type Create = ReturnType<typeof useCreateCompany>;

export interface CreateCompanyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Creates a company, then opens its page. A refusal stays in the dialog with what was typed. */
export function CreateCompanyDialog({ open, onOpenChange }: CreateCompanyDialogProps) {
  const create = useCreateCompany();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!create.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* The form is mounted only while the dialog is open, so each opening starts empty with a new key. */}
        <CreateCompanyForm create={create} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateCompanyForm({ create, onClose }: { create: Create; onClose: () => void }) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const navigate = useNavigate();
  // One key per attempt: a retry whose outcome is unknown repeats the same operation, never a second
  // company. After a refusal the user changes the request, which needs a new key.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const form = useForm<CreateCompanyValues>({
    resolver: zodResolver(createCompanyFormSchema),
    defaultValues: EMPTY,
  });
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    let created: { id: string };
    try {
      created = await create.mutateAsync({ values, idempotencyKey });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      if (!shouldKeepIdempotencyKey(error)) setIdempotencyKey(newIdempotencyKey());
      if (!applyServerErrors(form, error)) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
      return;
    }
    notify.success(t('create.done'));
    onClose();
    void navigate(paths.console.company(created.id));
  });

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => {
          void submit(event);
        }}
        className="grid gap-4"
      >
        <DialogHeader>
          <DialogTitle>{t('create.title')}</DialogTitle>
          <DialogDescription>{t('create.description')}</DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.code')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormDescription>{t('create.codeHint')}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.name')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="registrationNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.registrationNumber')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.email')}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phoneNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.phoneNumber')}</FormLabel>
              <FormControl>
                <Input type="tel" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.address')}</FormLabel>
              <FormControl>
                <Textarea autoComplete="off" {...field} />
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
          <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? tCommon('widgets.pending') : t('create.submit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
