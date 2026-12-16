import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormError, QueryState, StaleBanner } from '@/components/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { getErrorMessage, isStepUpCancelled, showSaveError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { notify } from '@/core/notify';

import { groupPermissions, allPermissionsQueryOptions } from '../api/permissions';
import { roleQueryOptions, useSetRolePermissions } from '../api/role';
import type { Permission, RoleDetail } from '../types';

interface PermissionValues {
  permissionIds: string[];
}

const valuesOf = (role: RoleDetail): PermissionValues => ({
  permissionIds: role.permissions.map((p) => p.id),
});

const KNOWN_MODULES = ['auth', 'cloudverify', 'files', 'notifications', 'audit'] as const;
const isKnownModule = (module: string): module is (typeof KNOWN_MODULES)[number] =>
  (KNOWN_MODULES as readonly string[]).includes(module);

/** The one role that always holds everything and cannot be changed. */
const isSuperAdmin = (role: RoleDetail) => role.isSystem && role.name === 'SuperAdmin';

export interface RolePermissionsProps {
  role: RoleDetail;
  etag: string | undefined;
  /** Tells the page whether there are unsaved choices (the page then holds back a rename). */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * A role's permissions. Whoever may manage roles and view permissions edits them (all but SuperAdmin's,
 * which is always everything); anyone else reads the codes. The UI only decides what shows: the API
 * is the authority.
 */
export function RolePermissions({ role, etag, onDirtyChange }: RolePermissionsProps) {
  const { t } = useTranslation('roles');
  const { hasPermission } = useAuth();
  const editable = hasPermission('auth.role.manage') && hasPermission('auth.permission.view');

  let body;
  if (isSuperAdmin(role)) {
    body = <p className="text-sm text-muted-foreground">{t('permissions.superAdmin')}</p>;
  } else if (editable) {
    body = <PermissionsEditor role={role} etag={etag} onDirtyChange={onDirtyChange} />;
  } else if (role.permissions.length === 0) {
    body = <p className="text-sm text-muted-foreground">{t('permissions.none')}</p>;
  } else {
    body = (
      <ul className="grid gap-1 text-sm">
        {role.permissions.map((permission) => (
          <li key={permission.id} className="flex items-center gap-2">
            <code>{permission.code}</code>
            {permission.isDeprecated ? (
              <Badge variant="outline">{t('permissions.deprecated')}</Badge>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-labelledby="role-permissions-heading" className="grid gap-3">
      <h2 id="role-permissions-heading" className="text-lg font-semibold">
        {t('permissions.heading')}
      </h2>
      {body}
    </section>
  );
}

function PermissionsEditor({ role, etag: propsEtag, onDirtyChange }: RolePermissionsProps) {
  const { t } = useTranslation('roles');
  const { t: tCommon } = useTranslation();
  const idPrefix = useId();
  // An unknown module (a new one the API declares) shows under its own name.
  const moduleLabel = (module: string) =>
    isKnownModule(module) ? t(`permissions.modules.${module}`) : module;
  const save = useSetRolePermissions(role.id);
  const { refetch } = useQuery(roleQueryOptions(role.id));
  const query = useQuery(allPermissionsQueryOptions());
  const form = useForm<PermissionValues>({ defaultValues: valuesOf(role) });
  const { isDirty } = form.formState;
  // The ETag the choices were made under: it follows the page while nothing is edited, and stays put
  // once something is, so a change someone else made meanwhile is a 412 and not silently overwritten.
  const [etag, setEtag] = useState(propsEtag);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => {
      onDirtyChange?.(false);
    };
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (isDirty) return;
    form.reset(valuesOf(role));
    setEtag(propsEtag);
  }, [form, isDirty, role, propsEtag]);

  const chosen = form.watch('permissionIds');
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

  const submit = form.handleSubmit(async ({ permissionIds }) => {
    form.clearErrors('root');
    try {
      await save.mutateAsync({ permissionIds, etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      return;
    }
    notify.success(t('permissions.saved'));
    // Clean again: the effect above takes the new role and ETag the save refreshed.
    form.reset({ permissionIds });
  });

  const toggle = (id: string, on: boolean) => {
    form.setValue('permissionIds', on ? [...chosen, id] : chosen.filter((v) => v !== id), {
      shouldDirty: true,
    });
  };

  // A deprecated permission the role holds is not in the list; it shows while chosen and cannot come back.
  const heldDeprecated: Permission[] = role.permissions
    .filter((p) => p.isDeprecated && chosen.includes(p.id))
    .map((p) => ({
      id: p.id,
      code: p.code,
      module: p.code.split('.')[0] ?? p.code,
      name: p.code,
      description: '',
      isDeprecated: true,
    }));

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
      className="grid gap-4"
    >
      <StaleBanner
        message={stale}
        onReload={() => {
          void reload();
        }}
      />
      <QueryState
        query={query}
        loading={<p className="text-sm text-muted-foreground">{t('permissions.loading')}</p>}
        empty={<p className="text-sm text-muted-foreground">{t('permissions.empty')}</p>}
        error={(error, retry) => (
          <div className="flex items-center justify-between gap-3 text-sm text-destructive">
            <span role="alert">{getErrorMessage(error)}</span>
            <Button type="button" variant="outline" size="sm" onClick={retry}>
              {tCommon('actions.retry')}
            </Button>
          </div>
        )}
      >
        {(permissions) => (
          <div className="grid gap-4">
            {groupPermissions([...permissions, ...heldDeprecated]).map((group) => (
              <fieldset key={group.module} className="grid gap-3 rounded-md border p-4">
                <legend className="px-1 text-sm font-semibold">{moduleLabel(group.module)}</legend>
                {group.permissions.map((permission) => {
                  const id = `${idPrefix}-${permission.id}`;
                  return (
                    <div key={permission.id} className="flex items-start gap-2">
                      <Checkbox
                        id={id}
                        className="mt-0.5"
                        checked={chosen.includes(permission.id)}
                        aria-describedby={permission.description ? `${id}-hint` : undefined}
                        onCheckedChange={(checked) => {
                          toggle(permission.id, checked === true);
                        }}
                      />
                      <div className="grid gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Label htmlFor={id} className="font-normal">
                            <code>{permission.code}</code>
                            {permission.name === permission.code ? null : (
                              <span className="text-muted-foreground"> {permission.name}</span>
                            )}
                          </Label>
                          {permission.isDeprecated ? (
                            <Badge variant="outline">{t('permissions.deprecated')}</Badge>
                          ) : null}
                        </div>
                        {permission.description ? (
                          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                            {permission.description}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </fieldset>
            ))}
          </div>
        )}
      </QueryState>
      <FormError message={failure} />
      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? tCommon('widgets.pending') : t('permissions.save')}
        </Button>
      </div>
    </form>
  );
}
