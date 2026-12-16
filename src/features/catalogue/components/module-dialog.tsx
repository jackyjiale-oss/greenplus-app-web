import { zodResolver } from '@hookform/resolvers/zod';
import { type QueryObserverResult, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormError, QueryState, StaleBanner } from '@/components/feedback';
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
import { isStepUpCancelled, showSaveError } from '@/core/api';
import { notify } from '@/core/notify';
import { useStaleReload } from '@/hooks/use-stale-reload';

import {
  catalogueModuleQueryOptions,
  type ModuleWithEtag,
  useAddModule,
  useUpdateModule,
} from '../api/modules';
import {
  addModuleFormSchema,
  type AddModuleValues,
  updateModuleFormSchema,
  type UpdateModuleValues,
} from '../schemas/app';
import type { CatalogueApp, CatalogueModule } from '../types';

export interface ModuleDialogProps {
  app: CatalogueApp;
  /** The module to edit; without it the dialog adds one. */
  moduleId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds a module to an app, or edits one. A refusal stays in the dialog with what was typed. */
export function ModuleDialog({ app, moduleId, open, onOpenChange }: ModuleDialogProps) {
  // The mutations live here, so a save in flight keeps the dialog alive.
  const add = useAddModule(app.id);
  const update = useUpdateModule(app.id, moduleId ?? '');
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
        {/* Mounted only while open, so each opening starts fresh. */}
        {moduleId ? (
          <EditModule app={app} moduleId={moduleId} update={update} onClose={close} />
        ) : (
          <AddModuleForm app={app} add={add} onClose={close} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AddModuleForm({
  app,
  add,
  onClose,
}: {
  app: CatalogueApp;
  add: ReturnType<typeof useAddModule>;
  onClose: () => void;
}) {
  const { t } = useTranslation('catalogue');
  const { t: tCommon } = useTranslation();
  const form = useForm<AddModuleValues>({
    resolver: zodResolver(addModuleFormSchema),
    defaultValues: { code: '', name: '', sortOrder: '0' },
  });
  const failure = form.formState.errors.root?.server?.message;
  const code = form.watch('code');

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await add.mutateAsync(values);
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      return;
    }
    notify.success(t('moduleDialog.added'));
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
          <DialogTitle>{t('moduleDialog.addTitle')}</DialogTitle>
          <DialogDescription>
            {t('moduleDialog.addDescription', { name: app.name })}
          </DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.code')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormDescription>
                {t('moduleDialog.storedAs', { code: `${app.code}.${code.trim()}` })}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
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
        <FormError message={failure} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={add.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? tCommon('widgets.pending') : t('moduleDialog.addSubmit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

/** Reads the module with its ETag when the dialog opens (never from an older cached read). */
function EditModule({
  app,
  moduleId,
  update,
  onClose,
}: {
  app: CatalogueApp;
  moduleId: string;
  update: ReturnType<typeof useUpdateModule>;
  onClose: () => void;
}) {
  const query = useQuery({
    ...catalogueModuleQueryOptions(app.id, moduleId),
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <QueryState query={query}>
      {(loaded) => (
        <EditModuleForm update={update} loaded={loaded} refetch={query.refetch} onClose={onClose} />
      )}
    </QueryState>
  );
}

const valuesOf = (module: CatalogueModule): UpdateModuleValues => ({
  name: module.name,
  sortOrder: String(module.sortOrder),
  isActive: module.isActive,
});

function EditModuleForm({
  update,
  loaded,
  refetch,
  onClose,
}: {
  update: ReturnType<typeof useUpdateModule>;
  loaded: ModuleWithEtag;
  refetch: () => Promise<QueryObserverResult<ModuleWithEtag>>;
  onClose: () => void;
}) {
  const { t } = useTranslation('catalogue');
  const { t: tCommon } = useTranslation();
  const form = useForm<UpdateModuleValues>({
    resolver: zodResolver(updateModuleFormSchema),
    defaultValues: valuesOf(loaded.data),
  });
  const { etag, reload } = useStaleReload({
    form,
    initialEtag: loaded.etag,
    refetch,
    toValues: (fresh: ModuleWithEtag) => valuesOf(fresh.data),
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
    notify.success(t('moduleDialog.saved'));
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
          <DialogTitle>{t('moduleDialog.editTitle')}</DialogTitle>
          <DialogDescription>
            {t('moduleDialog.editDescription', { code: loaded.data.code })}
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
          name="isActive"
          render={({ field }) => (
            <FormItem className="flex items-center gap-3">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel>{t('fields.active')}</FormLabel>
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
