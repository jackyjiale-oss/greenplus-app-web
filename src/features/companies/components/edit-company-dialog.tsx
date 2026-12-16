import { zodResolver } from '@hookform/resolvers/zod';
import type { QueryObserverResult } from '@tanstack/react-query';
import { useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import { applyServerErrors, getErrorMessage, isStepUpCancelled, toAppError } from '@/core/api';
import { notify } from '@/core/notify';

import { type CompanyWithEtag, useUpdateCompany } from '../api/company';
import { updateCompanyFormSchema, type UpdateCompanyValues } from '../schemas/company';
import type { CompanyDetail } from '../types';

function valuesOf(company: CompanyDetail): UpdateCompanyValues {
  return {
    name: company.name,
    registrationNumber: company.registrationNumber ?? '',
    email: company.email ?? '',
    phoneNumber: company.phoneNumber ?? '',
    address: company.address ?? '',
  };
}

export interface EditCompanyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company: CompanyWithEtag;
  refetch: () => Promise<QueryObserverResult<CompanyWithEtag>>;
}

/** Edits a company's details, conditionally on the ETag it was read under. */
export function EditCompanyDialog({
  open,
  onOpenChange,
  company,
  refetch,
}: EditCompanyDialogProps) {
  const update = useUpdateCompany(company.data.id);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!update.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts from the record as it is then. */}
        <EditCompanyForm
          company={company}
          refetch={refetch}
          update={update}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditCompanyForm({
  company,
  refetch,
  update,
  onClose,
}: {
  company: CompanyWithEtag;
  refetch: EditCompanyDialogProps['refetch'];
  update: ReturnType<typeof useUpdateCompany>;
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const [etag, setEtag] = useState(company.etag); // moves only on reload, never on a background refetch
  const form = useForm<UpdateCompanyValues>({
    resolver: zodResolver(updateCompanyFormSchema),
    defaultValues: valuesOf(company.data),
  });
  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;

  const reload = async () => {
    const fresh = await refetch();
    if (fresh.isError || !fresh.data) {
      form.setError('root.server', { type: 'server', message: getErrorMessage(fresh.error) });
      return;
    }
    form.reset(valuesOf(fresh.data.data));
    setEtag(fresh.data.etag);
    form.clearErrors('root');
  };

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await update.mutateAsync({ values, etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      const appError = toAppError(error);
      if (appError.status === 412) {
        form.setError('root.stale', { type: 'server', message: getErrorMessage(appError) });
      } else if (!applyServerErrors(form, appError) || form.formState.errors.root?.server) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(appError) });
      }
      return;
    }
    notify.success(t('edit.saved'));
    onClose();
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
          <DialogTitle>{t('edit.title')}</DialogTitle>
          <DialogDescription>{t('edit.description')}</DialogDescription>
        </DialogHeader>
        {stale ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-md border border-destructive p-3 text-sm text-destructive"
          >
            <span>{stale}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
              {t('edit.reload')}
            </Button>
          </div>
        ) : null}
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
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? tCommon('widgets.pending') : t('edit.submit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
