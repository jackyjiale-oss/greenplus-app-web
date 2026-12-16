import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { FormError, QueryState, StaleBanner } from '@/components/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { getErrorMessage, isStepUpCancelled, showSaveError } from '@/core/api';
import { notify, useConfirm } from '@/core/notify';
import { allRolesQueryOptions } from '@/features/roles';
import { useStaleReload } from '@/hooks/use-stale-reload';

import { type UserWithEtag, useAssignRoles, userQueryOptions } from '../api/user';
import type { UserDetail } from '../types';

const rolesFormSchema = z.object({ roleIds: z.array(z.string()) });
type RolesValues = z.infer<typeof rolesFormSchema>;

const valuesOf = (user: UserDetail): RolesValues => ({ roleIds: user.roles.map((r) => r.id) });

export interface EditUserRolesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserDetail;
  etag: string | undefined;
}

/** Replaces a user's roles, conditionally on the ETag the page read them under. */
export function EditUserRolesDialog({ open, onOpenChange, user, etag }: EditUserRolesDialogProps) {
  const assign = useAssignRoles(user.id);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!assign.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts from the roles as they are then. */}
        <EditUserRolesForm
          user={user}
          etag={etag}
          assign={assign}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditUserRolesForm({
  user,
  etag: initialEtag,
  assign,
  onClose,
}: {
  user: UserDetail;
  etag: string | undefined;
  assign: ReturnType<typeof useAssignRoles>;
  onClose: () => void;
}) {
  const { t } = useTranslation('users');
  const { t: tCommon } = useTranslation();
  const confirm = useConfirm();
  const { refetch } = useQuery(userQueryOptions(user.id));
  const form = useForm<RolesValues>({
    resolver: zodResolver(rolesFormSchema),
    defaultValues: valuesOf(user),
  });
  const { etag, reload } = useStaleReload({
    form,
    initialEtag,
    refetch,
    toValues: (fresh: UserWithEtag) => valuesOf(fresh.data),
  });
  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;
  const chosen = form.watch('roleIds');

  const submit = form.handleSubmit(async ({ roleIds }) => {
    form.clearErrors('root');
    if (roleIds.length === 0) {
      const ok = await confirm({
        title: t('roles.none.title'),
        description: t('roles.none.description'),
        confirmLabel: t('roles.none.confirm'),
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await assign.mutateAsync({ roleIds, etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      return;
    }
    notify.success(t('roles.saved'));
    onClose();
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle>{t('roles.title')}</DialogTitle>
        <DialogDescription>{t('roles.description', { name: user.displayName })}</DialogDescription>
      </DialogHeader>
      <StaleBanner
        message={stale}
        onReload={() => {
          void reload();
        }}
      />
      <RoleChoices
        value={chosen}
        onChange={(next) => {
          form.setValue('roleIds', next, { shouldDirty: true });
        }}
      />
      <FormError message={failure} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={assign.isPending} onClick={onClose}>
          {tCommon('actions.cancel')}
        </Button>
        <Button type="submit" disabled={assign.isPending}>
          {assign.isPending ? tCommon('widgets.pending') : t('roles.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function RoleChoices({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { t } = useTranslation('users');
  const { t: tRoles } = useTranslation('roles');
  const { t: tCommon } = useTranslation();
  const idPrefix = useId();
  const query = useQuery(allRolesQueryOptions());
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{tRoles('picker.label')}</legend>
      <QueryState
        query={query}
        loading={<p className="text-sm text-muted-foreground">{tRoles('picker.loading')}</p>}
        empty={<p className="text-sm text-muted-foreground">{tRoles('picker.empty')}</p>}
        error={(error, retry) => (
          <div className="flex items-center justify-between gap-3 text-sm text-destructive">
            <span role="alert">{getErrorMessage(error)}</span>
            <Button type="button" variant="outline" size="sm" onClick={retry}>
              {tCommon('actions.retry')}
            </Button>
          </div>
        )}
      >
        {(roles) =>
          roles.map((role) => {
            const id = `${idPrefix}-${role.id}`;
            return (
              <div key={role.id} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={value.includes(role.id)}
                  aria-describedby={role.isSystem ? `${id}-system` : undefined}
                  onCheckedChange={(checked) => {
                    onChange(
                      checked === true ? [...value, role.id] : value.filter((v) => v !== role.id),
                    );
                  }}
                />
                <Label htmlFor={id} className="font-normal">
                  {role.name}
                </Label>
                {role.isSystem ? (
                  <Badge id={`${id}-system`} variant="secondary">
                    {t('roles.system')}
                  </Badge>
                ) : null}
              </div>
            );
          })
        }
      </QueryState>
    </fieldset>
  );
}
