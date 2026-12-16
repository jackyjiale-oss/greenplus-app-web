import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState, NotFoundState, QueryState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
import { isLocale } from '@/config/constants';
import { paths } from '@/config/paths';
import { isAppError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { formatDateTime } from '@/lib/format';

import { EditUserRolesDialog } from './edit-user-roles-dialog';
import { UserActions } from './user-actions';
import { UserStatusBadge } from './user-status-badge';
import { type UserWithEtag, userQueryOptions } from '../api/user';

function UserDetails({ user: { data, etag } }: { user: UserWithEtag }) {
  const { t } = useTranslation('users');
  const { t: tCommon } = useTranslation();
  const { hasPermission } = useAuth();
  const [editing, setEditing] = useState(false);
  const canEditRoles = hasPermission('auth.user.assign_roles') && hasPermission('auth.role.view');

  return (
    <div className="grid gap-6">
      <PageHeader
        title={data.displayName}
        description={data.email}
        breadcrumbs={[
          { label: t('list.title'), to: paths.console.users() },
          { label: data.displayName },
        ]}
        actions={<UserActions user={data} />}
      />
      <DetailList
        items={[
          {
            label: t('user.details.email'),
            value: `${data.email} (${data.emailConfirmed ? t('user.details.confirmed') : t('user.details.unconfirmed')})`,
          },
          {
            label: t('user.details.language'),
            value: isLocale(data.locale) ? tCommon(`language.names.${data.locale}`) : data.locale,
          },
          { label: t('user.details.timeZone'), value: data.timeZone },
          {
            label: t('user.details.status'),
            value: <UserStatusBadge status={data.status} isLockedOut={data.isLockedOut} />,
          },
          ...(data.lockoutEnd
            ? [{ label: t('user.details.lockedUntil'), value: formatDateTime(data.lockoutEnd) }]
            : []),
          {
            label: t('user.details.mfa'),
            value: data.mfaEnabled ? t('user.details.on') : t('user.details.off'),
          },
          {
            label: t('user.details.password'),
            value: data.hasPassword
              ? data.passwordChangedAt
                ? t('user.details.passwordChanged', {
                    when: formatDateTime(data.passwordChangedAt),
                  })
                : null
              : t('user.details.passwordNotSet'),
          },
          {
            label: t('user.details.lastSignIn'),
            value: data.lastLoginAt ? formatDateTime(data.lastLoginAt) : t('list.never'),
          },
          { label: t('user.details.created'), value: formatDateTime(data.createdAt) },
        ]}
      />
      <section aria-labelledby="user-roles-heading" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="user-roles-heading" className="text-lg font-semibold">
            {t('user.roles.heading')}
          </h2>
          {canEditRoles ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditing(true);
              }}
            >
              {t('user.roles.edit')}
            </Button>
          ) : null}
        </div>
        {data.roles.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {data.roles.map((role) => (
              <li key={role.id} className="rounded-md border px-2 py-1 text-sm">
                {role.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t('user.roles.none')}</p>
        )}
      </section>
      {canEditRoles ? (
        <EditUserRolesDialog open={editing} onOpenChange={setEditing} user={data} etag={etag} />
      ) : null}
    </div>
  );
}

/** One user: details, account actions and roles. */
export function UserPage({ userId }: { userId: string }) {
  const { t } = useTranslation('users');
  const query = useQuery(userQueryOptions(userId));

  return (
    <QueryState
      query={query}
      error={(error, retry) =>
        isAppError(error) && error.status === 404 ? (
          <NotFoundState
            headingLevel={1}
            title={t('user.notFound.title')}
            description={t('user.notFound.description')}
            backTo={{ to: paths.console.users(), label: t('user.notFound.back') }}
          />
        ) : (
          <ErrorState error={error} onRetry={retry} />
        )
      }
    >
      {(user) => <UserDetails user={user} />}
    </QueryState>
  );
}
