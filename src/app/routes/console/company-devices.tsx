import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { RequirePermission, useAuth } from '@/core/auth';
import { DevicesPage } from '@/features/company-devices';

import { useConsoleMemberLinks } from './console-member-links';

function ConsoleDevices({ companyId }: { companyId: string }) {
  const { hasPermission } = useAuth();
  const { t } = useTranslation('companyDevices');
  const links = useConsoleMemberLinks(companyId);
  // Companies › the company › Devices, the last being this page.
  const breadcrumbs = useMemo(
    () => [...(links.parents ?? []), { label: t('devices.title') }],
    [links.parents, t],
  );
  return (
    <DevicesPage
      companyId={companyId}
      memberLink={links.member}
      canManage={hasPermission('cloudverify.member.manage')}
      breadcrumbs={breadcrumbs}
    />
  );
}

/** `/console/companies/:companyId/devices`: a company's device queue. Needs `cloudverify.company.view`. */
export function Component() {
  const { companyId = '' } = useParams();
  return (
    <RequirePermission permission="cloudverify.company.view">
      <ConsoleDevices key={companyId} companyId={companyId} />
    </RequirePermission>
  );
}
