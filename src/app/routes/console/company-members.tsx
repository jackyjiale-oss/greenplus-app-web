import { useParams } from 'react-router';

import { RequirePermission, useAuth } from '@/core/auth';
import { MembersPage } from '@/features/company-members';

import { useConsoleMemberLinks } from './console-member-links';

function ConsoleMembers({ companyId }: { companyId: string }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('cloudverify.member.manage');
  return (
    <MembersPage
      companyId={companyId}
      links={useConsoleMemberLinks(companyId)}
      access={{ canManage, canManageAdmins: canManage }}
    />
  );
}

/** `/console/companies/:companyId/members`: a company's members. Needs `cloudverify.company.view`. */
export function Component() {
  const { companyId = '' } = useParams();
  return (
    <RequirePermission permission="cloudverify.company.view">
      <ConsoleMembers key={companyId} companyId={companyId} />
    </RequirePermission>
  );
}
