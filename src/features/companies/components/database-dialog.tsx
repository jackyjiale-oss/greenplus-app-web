import { zodResolver } from '@hookform/resolvers/zod';
import { type QueryObserverResult, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { QueryState } from '@/components/feedback';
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
import { Switch } from '@/components/ui/switch';
import {
  applyServerErrors,
  getErrorMessage,
  isStepUpCancelled,
  newIdempotencyKey,
  shouldKeepIdempotencyKey,
  toAppError,
} from '@/core/api';
import { notify } from '@/core/notify';

import {
  databaseQueryOptions,
  type DatabaseWithEtag,
  useAddDatabase,
  useUpdateDatabase,
} from '../api/databases';
import {
  addDatabaseFormSchema,
  type AddDatabaseValues,
  editDatabaseFormSchema,
  type EditDatabaseValues,
} from '../schemas/company';
import type { CompanyDatabase } from '../types';

export interface DatabaseDialogProps {
  companyId: string;
  /** The database to edit; without it the dialog adds one. */
  database?: CompanyDatabase;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds a database to a company, or edits one. A refusal stays in the dialog with what was typed. */
export function DatabaseDialog({ companyId, database, open, onOpenChange }: DatabaseDialogProps) {
  const close = () => {
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so each opening starts fresh (empty, with a new idempotency key). */}
        {database ? (
          <EditDatabase companyId={companyId} database={database} onClose={close} />
        ) : (
          <AddDatabaseForm companyId={companyId} onClose={close} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function AddDatabaseForm({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const add = useAddDatabase(companyId);
  // One key per attempt: a retry whose outcome is unknown repeats the same operation, never a second
  // database. After a refusal the user changes the request, which needs a new key.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const form = useForm<AddDatabaseValues>({
    resolver: zodResolver(addDatabaseFormSchema),
    defaultValues: { code: '', databaseName: '', label: '' },
  });
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await add.mutateAsync({ values, idempotencyKey });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      if (!shouldKeepIdempotencyKey(error)) setIdempotencyKey(newIdempotencyKey());
      if (!applyServerErrors(form, error) || form.formState.errors.root?.server) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
      return;
    }
    notify.success(t('databaseDialog.added'));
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
          <DialogTitle>{t('databaseDialog.addTitle')}</DialogTitle>
          <DialogDescription>{t('databaseDialog.addDescription')}</DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('databaseDialog.code')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="databaseName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('databaseDialog.databaseName')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="label"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('databaseDialog.label')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormError message={failure} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={add.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? tCommon('widgets.pending') : t('databaseDialog.addSubmit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

/** Reads the database with its ETag when the dialog opens (never from an older cached read). */
function EditDatabase({
  companyId,
  database,
  onClose,
}: {
  companyId: string;
  database: CompanyDatabase;
  onClose: () => void;
}) {
  const query = useQuery({
    ...databaseQueryOptions(companyId, database.id),
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <QueryState query={query}>
      {(loaded) => (
        <EditDatabaseForm
          companyId={companyId}
          loaded={loaded}
          refetch={query.refetch}
          onClose={onClose}
        />
      )}
    </QueryState>
  );
}

const editValuesOf = (database: CompanyDatabase): EditDatabaseValues => ({
  databaseName: database.databaseName,
  label: database.label,
  isActive: database.isActive,
});

function EditDatabaseForm({
  companyId,
  loaded,
  refetch,
  onClose,
}: {
  companyId: string;
  loaded: DatabaseWithEtag;
  refetch: () => Promise<QueryObserverResult<DatabaseWithEtag>>;
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const update = useUpdateDatabase(companyId, loaded.data.id);
  const [etag, setEtag] = useState(loaded.etag); // moves only on reload, never on a background refetch
  const form = useForm<EditDatabaseValues>({
    resolver: zodResolver(editDatabaseFormSchema),
    defaultValues: editValuesOf(loaded.data),
  });
  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;

  const reload = async () => {
    const fresh = await refetch();
    if (fresh.isError || !fresh.data) {
      form.setError('root.server', { type: 'server', message: getErrorMessage(fresh.error) });
      return;
    }
    form.reset(editValuesOf(fresh.data.data));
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
    notify.success(t('databaseDialog.saved'));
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
          <DialogTitle>{t('databaseDialog.editTitle')}</DialogTitle>
          <DialogDescription>
            {t('databaseDialog.editDescription', { code: loaded.data.code })}
          </DialogDescription>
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
          name="databaseName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('databaseDialog.databaseName')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="label"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('databaseDialog.label')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <FormItem className="flex items-center gap-3">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel>{t('databaseDialog.active')}</FormLabel>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormError message={failure} />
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
