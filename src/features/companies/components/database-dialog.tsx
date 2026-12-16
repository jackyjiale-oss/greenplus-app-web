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
import { isStepUpCancelled, newIdempotencyKey, shouldKeepIdempotencyKey } from '@/core/api';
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
import { FormError, StaleBanner } from './record-form';
import { showSaveError, useStaleReload } from './record-form-helpers';

export interface DatabaseDialogProps {
  companyId: string;
  /** The database to edit; without it the dialog adds one. */
  database?: CompanyDatabase;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds a database to a company, or edits one. A refusal stays in the dialog with what was typed. */
export function DatabaseDialog({ companyId, database, open, onOpenChange }: DatabaseDialogProps) {
  // The mutations live here, not in the forms, so a save in flight keeps the dialog (and the add form's
  // idempotency key) alive: closing mid-save and reopening would send a new key and could add twice.
  const add = useAddDatabase(companyId);
  const update = useUpdateDatabase(companyId, database?.id ?? '');
  const pending = add.isPending || update.isPending;
  const close = () => {
    onOpenChange(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts fresh (empty, with a new idempotency key). */}
        {database ? (
          <EditDatabase database={database} companyId={companyId} update={update} onClose={close} />
        ) : (
          <AddDatabaseForm add={add} onClose={close} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AddDatabaseForm({
  add,
  onClose,
}: {
  add: ReturnType<typeof useAddDatabase>;
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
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
      showSaveError(form, error);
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
  update,
  onClose,
}: {
  companyId: string;
  database: CompanyDatabase;
  update: ReturnType<typeof useUpdateDatabase>;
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
          update={update}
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
  update,
  loaded,
  refetch,
  onClose,
}: {
  update: ReturnType<typeof useUpdateDatabase>;
  loaded: DatabaseWithEtag;
  refetch: () => Promise<QueryObserverResult<DatabaseWithEtag>>;
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const form = useForm<EditDatabaseValues>({
    resolver: zodResolver(editDatabaseFormSchema),
    defaultValues: editValuesOf(loaded.data),
  });
  const { etag, reload } = useStaleReload({
    form,
    initialEtag: loaded.etag,
    refetch,
    toValues: (fresh: DatabaseWithEtag) => editValuesOf(fresh.data),
  });
  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await update.mutateAsync({ values, etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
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
        <StaleBanner
          message={stale}
          onReload={() => {
            void reload();
          }}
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
