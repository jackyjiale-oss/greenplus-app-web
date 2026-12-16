import { useParams } from 'react-router';

import { RequirePermission, useAuth } from '@/core/auth';
import { MemberPage } from '@/features/company-members';

import { useConsoleMemberLinks } from './console-member-links';

function ConsoleMember({ companyId, memberId }: { companyId: string; memberId: string }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('cloudverify.member.manage');
  return (
    <MemberPage
      companyId={companyId}
      memberId={memberId}
      links={useConsoleMemberLinks(companyId)}
      access={{ canManage, canManageAdmins: canManage }}
    />
  );
}

/** `/console/companies/:companyId/members/:memberId`: one member. Needs `cloudverify.company.view`. */
export function Component() {
  const { companyId = '', memberId = '' } = useParams();
  return (
    <RequirePermission permission="cloudverify.company.view">
      <ConsoleMember key={`${companyId}/${memberId}`} companyId={companyId} memberId={memberId} />
    </RequirePermission>
  );
}
