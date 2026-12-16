import { type QueryObserverResult, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ErrorState, NotFoundState, QueryState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { EntityTabs } from '@/components/ui/entity-tabs';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { paths } from '@/config/paths';
import { isAppError } from '@/core/api';
import { Can, useAuth } from '@/core/auth';
import { notify } from '@/core/notify';

import { CompanyAppsTab } from './company-apps-tab';
import { CompanyDatabasesTab } from './company-databases-tab';
import { CompanyOverviewTab } from './company-overview-tab';
import { CompanyServerTab } from './company-server-tab';
import { type CompanyWithEtag, companyQueryOptions, useCompanyStatus } from '../api/company';

type Refetch = () => Promise<QueryObserverResult<CompanyWithEtag>>;

function CompanyDetails({
  companyId,
  company,
  refetch,
}: {
  companyId: string;
  company: CompanyWithEtag;
  refetch: Refetch;
}) {
  const { t } = useTranslation('companies');
  const { hasPermission } = useAuth();
  const status = useCompanyStatus(companyId);
  const [disabling, setDisabling] = useState(false);
  const { data } = company;

  const enable = async () => {
    try {
      await status.enable();
      notify.success(t('company.done.enable'));
    } catch {
      // The global mutation handler has shown the error.
    }
  };

  const tabs = [
    {
      id: 'overview',
      label: t('company.tabs.overview'),
      content: <CompanyOverviewTab company={company} refetch={refetch} />,
    },
    {
      id: 'server',
      label: t('company.tabs.server'),
      content: <CompanyServerTab company={data} />,
    },
    {
      id: 'databases',
      label: t('company.tabs.databases'),
      content: <CompanyDatabasesTab company={data} />,
    },
    {
      id: 'apps',
      label: t('company.tabs.apps'),
      content: <CompanyAppsTab company={data} />,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={data.name}
        description={data.code}
        breadcrumbs={[
          { label: t('list.title'), to: paths.console.companies() },
          { label: data.name },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to={paths.console.companyMembers(companyId)}>
                {t('company.actions.members')}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={paths.console.companyDevices(companyId)}>
                {t('company.actions.devices')}
              </Link>
            </Button>
            {hasPermission('cloudverify.company.manage') ? (
              data.status === 'Active' ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDisabling(true);
                  }}
                >
                  {t('company.actions.disable')}
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={status.isPending}
                  onClick={() => {
                    void enable();
                  }}
                >
                  {t('company.actions.enable')}
                </Button>
              )
            ) : null}
          </div>
        }
      />
      <EntityTabs tabs={tabs} resetListParams />
      <Can permission="cloudverify.company.manage">
        <ReasonDialog
          open={disabling}
          onOpenChange={setDisabling}
          title={t('company.disable.title')}
          description={t('company.disable.description', { name: data.name })}
          confirmLabel={t('company.disable.confirm')}
          onConfirm={async (reason) => {
            await status.disable(reason);
            notify.success(t('company.done.disable'));
          }}
        />
      </Can>
    </div>
  );
}

/** One company: overview, server login and databases, with disable and enable. */
export function CompanyPage({ companyId }: { companyId: string }) {
  const { t } = useTranslation('companies');
  const query = useQuery(companyQueryOptions(companyId));

  return (
    <QueryState
      query={query}
      error={(error, retry) =>
        isAppError(error) && error.status === 404 ? (
          <NotFoundState
            headingLevel={1}
            title={t('company.notFound.title')}
            description={t('company.notFound.description')}
            backTo={{ to: paths.console.companies(), label: t('company.notFound.back') }}
          />
        ) : (
          <ErrorState error={error} onRetry={retry} />
        )
      }
    >
      {(company) => (
        <CompanyDetails companyId={companyId} company={company} refetch={query.refetch} />
      )}
    </QueryState>
  );
}
