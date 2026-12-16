import { type QueryObserverResult, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState, NotFoundState, QueryState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
import { EntityTabs } from '@/components/ui/entity-tabs';
import { paths } from '@/config/paths';
import { isAppError } from '@/core/api';
import { Can } from '@/core/auth';

import { ActiveBadge } from './active-badge';
import { AppModulesTab } from './app-modules-tab';
import { AppRoutesTab } from './app-routes-tab';
import { EditAppDialog } from './edit-app-dialog';
import { type AppWithEtag, catalogueAppQueryOptions } from '../api/app';

type Refetch = () => Promise<QueryObserverResult<AppWithEtag>>;

function AppOverviewTab({ app, refetch }: { app: AppWithEtag; refetch: Refetch }) {
  const { t } = useTranslation('catalogue');
  const [editing, setEditing] = useState(false);
  const { data } = app;

  return (
    <div className="grid gap-6">
      <DetailList
        items={[
          { label: t('fields.description'), value: data.description },
          { label: t('fields.status'), value: <ActiveBadge isActive={data.isActive} /> },
          { label: t('fields.sortOrder'), value: String(data.sortOrder) },
          { label: t('fields.minAppVersion'), value: data.minAppVersion },
          { label: t('fields.latestAppVersion'), value: data.latestAppVersion },
        ]}
      />
      <Can permission="cloudverify.catalog.manage">
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEditing(true);
            }}
          >
            {t('app.actions.edit')}
          </Button>
        </div>
        <EditAppDialog open={editing} onOpenChange={setEditing} app={app} refetch={refetch} />
      </Can>
    </div>
  );
}

function AppDetails({ app, refetch }: { app: AppWithEtag; refetch: Refetch }) {
  const { t } = useTranslation('catalogue');
  const { data } = app;

  // Add a tab by adding an entry.
  const tabs = [
    {
      id: 'overview',
      label: t('app.tabs.overview'),
      content: <AppOverviewTab app={app} refetch={refetch} />,
    },
    {
      id: 'modules',
      label: t('app.tabs.modules'),
      content: <AppModulesTab app={data} />,
    },
    {
      id: 'routes',
      label: t('app.tabs.routes'),
      content: <AppRoutesTab app={data} />,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={data.name}
        description={data.code}
        breadcrumbs={[
          { label: t('title'), to: paths.console.catalogueApps() },
          { label: data.name },
        ]}
      />
      <EntityTabs tabs={tabs} resetListParams />
    </div>
  );
}

/** One catalogue app: its details and modules. */
export function AppPage({ appId }: { appId: string }) {
  const { t } = useTranslation('catalogue');
  const query = useQuery(catalogueAppQueryOptions(appId));

  return (
    <QueryState
      query={query}
      error={(error, retry) =>
        isAppError(error) && error.status === 404 ? (
          <NotFoundState
            headingLevel={1}
            title={t('app.notFound.title')}
            description={t('app.notFound.description')}
            backTo={{ to: paths.console.catalogueApps(), label: t('app.notFound.back') }}
          />
        ) : (
          <ErrorState error={error} onRetry={retry} />
        )
      }
    >
      {(app) => <AppDetails app={app} refetch={query.refetch} />}
    </QueryState>
  );
}
