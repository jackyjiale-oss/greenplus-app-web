import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { ErrorState, NotFoundState, QueryState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
import { EntityTabs } from '@/components/ui/entity-tabs';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { paths } from '@/config/paths';
import { isAppError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { notify } from '@/core/notify';
import { formatDate, formatDateTime } from '@/lib/format';

import { memberQueryOptions, useMemberStatus } from '../api/member';
import type { CompanyMemberDetail } from '../types';
import { MemberAppsTab } from './member-apps-tab';
import { MemberDevicesTab } from './member-devices-tab';
import { MemberStatusBadge } from './member-status-badge';

/** The display name, or the email when the name is missing or empty. */
function nameOf({ displayName, email }: CompanyMemberDetail): string {
  return displayName !== null && displayName !== '' ? displayName : (email ?? '');
}

function MemberDetails({ companyId, member }: { companyId: string; member: CompanyMemberDetail }) {
  const { t } = useTranslation('companyMembers');
  const { user } = useAuth();
  const status = useMemberStatus(companyId, member.id);
  const [disabling, setDisabling] = useState(false);

  // The API refuses both (409 / 403), so the UI does not offer them.
  const canChangeStatus = member.memberType !== 'CompanyAdmin' && member.userId !== user?.id;
  const name = nameOf(member);

  const enable = async () => {
    try {
      await status.enable();
      notify.success(t('member.done.enable'));
    } catch {
      // The global mutation handler has shown the error.
    }
  };

  const tabs = [
    {
      id: 'apps',
      label: t('member.tabs.apps'),
      content: <MemberAppsTab companyId={companyId} member={member} />,
    },
    {
      id: 'devices',
      label: t('member.tabs.devices'),
      content: <MemberDevicesTab companyId={companyId} memberId={member.id} />,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={name}
        breadcrumbs={[
          { label: t('members.title'), to: paths.company.members(companyId) },
          { label: name },
        ]}
        actions={
          canChangeStatus ? (
            member.status === 'Active' ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDisabling(true);
                }}
              >
                {t('member.actions.disable')}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={status.isPending}
                onClick={() => {
                  void enable();
                }}
              >
                {t('member.actions.enable')}
              </Button>
            )
          ) : undefined
        }
      />
      <DetailList
        items={[
          { label: t('members.columns.email'), value: member.email },
          { label: t('members.columns.employeeCode'), value: member.employeeCode },
          { label: t('members.columns.type'), value: t(`members.type.${member.memberType}`) },
          {
            label: t('members.columns.status'),
            value: <MemberStatusBadge status={member.status} />,
          },
          ...(member.status === 'Disabled'
            ? [
                { label: t('member.details.reason'), value: member.statusReason },
                {
                  label: t('member.details.statusChanged'),
                  value: member.statusChangedAt ? formatDateTime(member.statusChangedAt) : null,
                },
              ]
            : []),
          { label: t('members.columns.added'), value: formatDate(member.createdAt) },
        ]}
      />
      <EntityTabs tabs={tabs} resetListParams />
      <ReasonDialog
        open={disabling}
        onOpenChange={setDisabling}
        title={t('member.disable.title')}
        description={t('member.disable.description', { name })}
        confirmLabel={t('member.actions.disable')}
        onConfirm={async (reason) => {
          await status.disable(reason);
          notify.success(t('member.done.disable'));
        }}
      />
    </div>
  );
}

/** One member (`/c/:companyId/members/:memberId`): details, disable or enable, and app access. */
export function MemberPage() {
  const { t } = useTranslation('companyMembers');
  const { companyId = '', memberId = '' } = useParams();
  const query = useQuery(memberQueryOptions(companyId, memberId));

  return (
    <QueryState
      query={query}
      error={(error, retry) =>
        isAppError(error) && error.status === 404 ? (
          <NotFoundState
            headingLevel={1}
            title={t('member.notFound.title')}
            description={t('member.notFound.description')}
            backTo={{ to: paths.company.members(companyId), label: t('member.notFound.back') }}
          />
        ) : (
          <ErrorState error={error} onRetry={retry} />
        )
      }
    >
      {(member) => <MemberDetails companyId={companyId} member={member} />}
    </QueryState>
  );
}
