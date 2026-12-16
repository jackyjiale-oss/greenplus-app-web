import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ErrorState, NotFoundState, QueryState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';
import { isAppError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { notify, useConfirm } from '@/core/notify';

import { EditRoleDialog } from './edit-role-dialog';
import { RolePermissions } from './role-permissions';
import { type RoleWithEtag, roleQueryOptions, useDeleteRole } from '../api/role';

function RoleDetails({ role: { data, etag } }: { role: RoleWithEtag }) {
  const { t } = useTranslation('roles');
  const { hasPermission } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const remove = useDeleteRole(data.id);
  const [editing, setEditing] = useState(false);
  // A rename bumps the role's ETag, which would make the dirty permission form's pinned ETag a 412.
  const [permissionsDirty, setPermissionsDirty] = useState(false);
  const hintId = useId();
  const canManage = hasPermission('auth.role.manage') && !data.isSystem;

  const onDelete = async () => {
    const ok = await confirm({
      title: t('role.delete.title', { name: data.name }),
      description: t('role.delete.description'),
      confirmLabel: t('role.delete.confirm'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync();
    } catch {
      return; // the shared mutation toast carries the API's message
    }
    notify.success(t('role.delete.done', { name: data.name }));
    void navigate(paths.console.roles());
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title={data.name}
        description={data.description}
        breadcrumbs={[{ label: t('list.title'), to: paths.console.roles() }, { label: data.name }]}
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={remove.isPending || permissionsDirty}
                aria-describedby={permissionsDirty ? hintId : undefined}
                onClick={() => {
                  setEditing(true);
                }}
              >
                {t('role.edit')}
              </Button>
              {permissionsDirty ? (
                <span id={hintId} className="text-sm text-muted-foreground">
                  {t('role.editBlocked')}
                </span>
              ) : null}
              <Button
                type="button"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => {
                  void onDelete();
                }}
              >
                {t('role.delete.action')}
              </Button>
            </div>
          ) : null
        }
      />
      {data.isSystem ? (
        <div>
          <Badge variant="secondary">{t('role.system')}</Badge>
        </div>
      ) : null}
      <RolePermissions role={data} etag={etag} onDirtyChange={setPermissionsDirty} />
      {canManage ? (
        <EditRoleDialog open={editing} onOpenChange={setEditing} role={data} etag={etag} />
      ) : null}
    </div>
  );
}

/** One role: its details, Edit and Delete for who may manage it, and its permissions. */
export function RolePage({ roleId }: { roleId: string }) {
  const { t } = useTranslation('roles');
  const query = useQuery(roleQueryOptions(roleId));

  return (
    <QueryState
      query={query}
      error={(error, retry) =>
        isAppError(error) && error.status === 404 ? (
          <NotFoundState
            headingLevel={1}
            title={t('role.notFound.title')}
            description={t('role.notFound.description')}
            backTo={{ to: paths.console.roles(), label: t('role.notFound.back') }}
          />
        ) : (
          <ErrorState error={error} onRetry={retry} />
        )
      }
    >
      {(role) => <RoleDetails role={role} />}
    </QueryState>
  );
}
