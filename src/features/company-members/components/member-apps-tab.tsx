import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, QueryState } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { notify, useConfirm } from '@/core/notify';
import { type CompanyApp, useCompanyApps } from '@/features/company-devices';
import { formatDate } from '@/lib/format';

import { useGrant } from '../api/member';
import type { CompanyMemberDetail } from '../types';
import { GrantAppDialog } from './grant-app-dialog';

export interface MemberAppsTabProps {
  companyId: string;
  member: CompanyMemberDetail;
  /** Offer Grant, Edit access and Remove access. */
  canManage: boolean;
}

/** Every app the company subscribes to, merged with what this member holds of it. */
export function MemberAppsTab({ companyId, member, canManage }: MemberAppsTabProps) {
  const { t } = useTranslation('companyMembers');
  const confirm = useConfirm();
  const query = useCompanyApps(companyId);
  const { revoke, isRevoking } = useGrant(companyId, member.id);
  // The id, not a copy: the dialog reads the current app, so a refetch (after a 409) updates its seats.
  const [grantingId, setGrantingId] = useState<string>();

  const remove = async (app: CompanyApp) => {
    const ok = await confirm({
      title: t('apps.remove.title', { app: app.appName }),
      description: t('apps.remove.description', { app: app.appName }),
      confirmLabel: t('apps.remove.confirm'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await revoke(app.id);
      notify.success(t('apps.remove.done', { app: app.appName }));
    } catch {
      // The global mutation handler has shown the error.
    }
  };

  return (
    <QueryState query={query} empty={<EmptyState title={t('apps.empty')} />}>
      {(apps) => {
        const granting = apps.find((app) => app.id === grantingId);
        return (
          <>
            <ul className="grid gap-3" aria-label={t('apps.label')}>
              {apps.map((app) => {
                const current = member.apps.find((grant) => grant.companyAppId === app.id);
                // The API decides; this only warns that a new grant will likely be refused.
                const full = !current && app.maxUsers !== null && app.seatsUsed >= app.maxUsers;
                const names = current?.modules
                  .toSorted((a, b) => a.sortOrder - b.sortOrder)
                  .map((module) => module.name)
                  .join(', ');
                return (
                  <li
                    key={app.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
                  >
                    <div className="grid gap-1">
                      <span className="font-medium">{app.appName}</span>
                      {app.status === 'Disabled' ? (
                        <StatusBadge
                          status="Disabled"
                          tone={{ Disabled: 'danger' }}
                          label={t('apps.subscriptionDisabled')}
                        />
                      ) : current ? (
                        <>
                          <StatusBadge
                            status="Granted"
                            tone={{ Granted: 'success' }}
                            label={t('apps.granted')}
                          />
                          <span className="text-sm">{names}</span>
                          <span className="text-xs text-muted-foreground">
                            {current.expiryDate
                              ? t('apps.expires', { date: formatDate(current.expiryDate) })
                              : t('apps.noEndDate')}
                          </span>
                        </>
                      ) : (
                        <StatusBadge
                          status="NotGranted"
                          tone={{ NotGranted: 'neutral' }}
                          label={t('apps.notGranted')}
                        />
                      )}
                    </div>
                    {canManage && app.status === 'Active' && (
                      <div className="flex flex-wrap items-center gap-2">
                        {full && (
                          <span className="text-sm text-muted-foreground">
                            {t('apps.noSeatsLeft')}
                          </span>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant={current ? 'outline' : 'default'}
                          onClick={() => {
                            setGrantingId(app.id);
                          }}
                        >
                          {current ? t('apps.edit') : t('apps.grant')}
                        </Button>
                        {current && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isRevoking}
                            onClick={() => {
                              void remove(app);
                            }}
                          >
                            {t('apps.remove.confirm')}
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {canManage && granting && (
              <GrantAppDialog
                key={granting.id}
                companyId={companyId}
                memberId={member.id}
                app={granting}
                current={member.apps.find((grant) => grant.companyAppId === granting.id)}
                open
                onOpenChange={(open) => {
                  if (!open) setGrantingId(undefined);
                }}
              />
            )}
          </>
        );
      }}
    </QueryState>
  );
}
