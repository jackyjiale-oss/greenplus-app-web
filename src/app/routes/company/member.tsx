import { useParams } from 'react-router';

import { COMPANY_ADMIN_ACCESS, MemberPage } from '@/features/company-members';

import { companyMemberLinks } from './member-links';

/** `/c/:companyId/members/:memberId`: one member, their status and app access. */
export function Component() {
  const { companyId = '', memberId = '' } = useParams();
  return (
    <MemberPage
      companyId={companyId}
      memberId={memberId}
      links={companyMemberLinks(companyId)}
      access={COMPANY_ADMIN_ACCESS}
    />
  );
}
