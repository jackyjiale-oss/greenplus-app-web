import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { PageHeader } from '@/components/layout';
import { StatCard } from '@/components/ui/stat-card';
import { paths } from '@/config/paths';
import { useAdministeredCompanies } from '@/features/auth';
import { usePendingDeviceCount, useCompanyApps } from '@/features/company-devices';
import { useMemberCount } from '@/features/company-members';

import { AppsSummary } from './overview-apps';

/** The pending list is capped at 200 devices, so 200 means "200 or more". */
const PENDING_CAP = 200;

/** `/c/:companyId`: the company's overview. Each card loads and fails on its own. */
export function Component() {
  const { t } = useTranslation('common');
  const { companyId = '' } = useParams();
  const { companies } = useAdministeredCompanies();
  // RequireCompanyMembership has already checked that the user administers this company.
  const company = companies?.find((c) => c.id === companyId);

  const members = useMemberCount(companyId).query;
  const pending = usePendingDeviceCount(companyId).query;
  const apps = useCompanyApps(companyId);
  // A failed background refetch keeps the last good figure: only a card with no data shows the error.
  const failed = (query: { isError: boolean; data: unknown }) =>
    query.isError && query.data === undefined;

  const pendingCount = pending.data?.length ?? 0;

  return (
    <>
      <PageHeader title={company?.name ?? t('pages.overview')} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t('companyOverview.members')}
          value={members.data?.totalCount ?? 0}
          to={paths.company.members(companyId)}
          loading={members.isPending}
          error={members.data === undefined ? members.isError : members.data.totalCount == null}
          onRetry={() => void members.refetch()}
        />
        <StatCard
          label={t('companyOverview.pendingDevices')}
          value={pendingCount >= PENDING_CAP ? `${PENDING_CAP}+` : pendingCount}
          to={paths.company.devices(companyId)}
          loading={pending.isPending}
          error={failed(pending)}
          onRetry={() => void pending.refetch()}
        />
        <StatCard
          label={t('companyOverview.apps')}
          value={apps.data?.length ?? 0}
          to={paths.company.apps(companyId)}
          loading={apps.isPending}
          error={failed(apps)}
          onRetry={() => void apps.refetch()}
        />
      </div>
      <AppsSummary
        apps={apps.data}
        loading={apps.isPending}
        failed={failed(apps)}
        onRetry={() => void apps.refetch()}
      />
    </>
  );
}
