import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState, NotFoundState, QueryState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
import { EntityTabs } from '@/components/ui/entity-tabs';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { isAppError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { notify } from '@/core/notify';
import { formatDate, formatDateTime } from '@/lib/format';

import { memberQueryOptions, useMemberStatus } from '../api/member';
import type { CompanyMemberDetail, MemberAccess, MemberLinks } from '../types';
import { MemberAppsTab } from './member-apps-tab';
import { MemberDevicesTab } from './member-devices-tab';
import { memberName } from './member-name';
import { MemberStatusBadge } from './member-status-badge';

interface MemberPageProps {
  companyId: string;
  memberId: string;
  links: MemberLinks;
  access: MemberAccess;
}

function MemberDetails({
  companyId,
  member,
  links,
  access,
}: {
  companyId: string;
  member: CompanyMemberDetail;
  links: MemberLinks;
  access: MemberAccess;
}) {
  const { t } = useTranslation('companyMembers');
  const { user } = useAuth();
  const status = useMemberStatus(companyId, member.id);
  const [disabling, setDisabling] = useState(false);

  // The API refuses the rest (409 / 403), so the UI does not offer it: never your own membership, and a
  // company admin only for someone who may manage admins.
  const canChangeStatus =
    access.canManage &&
    member.userId !== user?.id &&
    (member.memberType !== 'CompanyAdmin' || access.canManageAdmins);
  const name = memberName(member, t('members.unknownMember'));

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
      content: <MemberAppsTab companyId={companyId} member={member} canManage={access.canManage} />,
    },
    {
      id: 'devices',
      label: t('member.tabs.devices'),
      content: (
        <MemberDevicesTab companyId={companyId} memberId={member.id} canManage={access.canManage} />
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={name}
        breadcrumbs={[
          ...(links.parents ?? []),
          { label: t('members.title'), to: links.members },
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

/** One member: details, disable or enable, and app access. */
export function MemberPage({ companyId, memberId, links, access }: MemberPageProps) {
  const { t } = useTranslation('companyMembers');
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
            backTo={{ to: links.members, label: t('member.notFound.back') }}
          />
        ) : (
          <ErrorState error={error} onRetry={retry} />
        )
      }
    >
      {(member) => (
        <MemberDetails companyId={companyId} member={member} links={links} access={access} />
      )}
    </QueryState>
  );
}
