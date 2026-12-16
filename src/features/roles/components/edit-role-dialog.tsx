import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { isStepUpCancelled, showSaveError } from '@/core/api';
import { notify } from '@/core/notify';
import { useStaleReload } from '@/hooks/use-stale-reload';

import { type RoleWithEtag, roleQueryOptions, useUpdateRole } from '../api/role';
import { roleFormSchema, type RoleFormValues } from '../schemas/role';
import type { RoleDetail } from '../types';

const valuesOf = (role: RoleDetail): RoleFormValues => ({
  name: role.name,
  description: role.description,
});

export interface EditRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleDetail;
  etag: string | undefined;
}

/** Edits a role's name and description, conditionally on the ETag the page read it under. */
export function EditRoleDialog({ open, onOpenChange, role, etag }: EditRoleDialogProps) {
  const update = useUpdateRole(role.id);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!update.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts from the role as it is then. */}
        <EditRoleForm
          role={role}
          etag={etag}
          update={update}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditRoleForm({
  role,
  etag: initialEtag,
  update,
  onClose,
}: {
  role: RoleDetail;
  etag: string | undefined;
  update: ReturnType<typeof useUpdateRole>;
  onClose: () => void;
}) {
  const { t } = useTranslation('roles');
  const { t: tCommon } = useTranslation();
  const { refetch } = useQuery(roleQueryOptions(role.id));
  const form = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: valuesOf(role),
  });
  const { etag, reload } = useStaleReload({
    form,
    initialEtag,
    refetch,
    toValues: (fresh: RoleWithEtag) => valuesOf(fresh.data),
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
          <DialogDescription>{t('edit.description', { name: role.name })}</DialogDescription>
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
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.descriptionLabel')}</FormLabel>
              <FormControl>
                <Textarea autoComplete="off" {...field} />
              </FormControl>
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
