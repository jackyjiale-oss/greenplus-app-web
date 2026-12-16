import { zodResolver } from '@hookform/resolvers/zod';
import type { QueryObserverResult } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormError, StaleBanner } from '@/components/feedback';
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { isStepUpCancelled, showSaveError } from '@/core/api';
import { notify } from '@/core/notify';
import { useStaleReload } from '@/hooks/use-stale-reload';

import { type AppWithEtag, useUpdateApp } from '../api/app';
import { updateAppFormSchema, type UpdateAppValues } from '../schemas/app';
import type { CatalogueApp } from '../types';

function valuesOf(app: CatalogueApp): UpdateAppValues {
  return {
    name: app.name,
    description: app.description ?? '',
    sortOrder: String(app.sortOrder),
    isActive: app.isActive,
    minAppVersion: app.minAppVersion ?? '',
    latestAppVersion: app.latestAppVersion ?? '',
  };
}

export interface EditAppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  app: AppWithEtag;
  refetch: () => Promise<QueryObserverResult<AppWithEtag>>;
}

/** Edits an app's details, conditionally on the ETag it was read under. */
export function EditAppDialog({ open, onOpenChange, app, refetch }: EditAppDialogProps) {
  const update = useUpdateApp(app.data.id);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!update.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts from the record as it is then. */}
        <EditAppForm
          app={app}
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

function EditAppForm({
  app,
  refetch,
  update,
  onClose,
}: {
  app: AppWithEtag;
  refetch: EditAppDialogProps['refetch'];
  update: ReturnType<typeof useUpdateApp>;
  onClose: () => void;
}) {
  const { t } = useTranslation('catalogue');
  const { t: tCommon } = useTranslation();
  const form = useForm<UpdateAppValues>({
    resolver: zodResolver(updateAppFormSchema),
    defaultValues: valuesOf(app.data),
  });
  const { etag, reload } = useStaleReload({
    form,
    initialEtag: app.etag,
    refetch,
    toValues: (fresh: AppWithEtag) => valuesOf(fresh.data),
  });
  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;
  const isActive = form.watch('isActive');

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await update.mutateAsync({ values, etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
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
          <DialogDescription>{t('edit.description', { code: app.data.code })}</DialogDescription>
        </DialogHeader>
        <StaleBanner
          message={stale}
          onReload={() => {
            void reload();
          }}
        />
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.name')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.description')}</FormLabel>
              <FormControl>
                <Textarea autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="sortOrder"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.sortOrder')}</FormLabel>
              <FormControl>
                <Input inputMode="numeric" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="minAppVersion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.minAppVersion')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="latestAppVersion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.latestAppVersion')}</FormLabel>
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
            <FormItem>
              <div className="flex items-center gap-3">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel>{t('fields.active')}</FormLabel>
              </div>
              {isActive ? null : <FormDescription>{t('edit.inactiveNote')}</FormDescription>}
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
