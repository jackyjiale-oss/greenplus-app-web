import { useParams } from 'react-router';

import { COMPANY_ADMIN_ACCESS, MembersPage } from '@/features/company-members';

import { companyMemberLinks } from './member-links';

/** `/c/:companyId/members`: the company's members. */
export function Component() {
  const { companyId = '' } = useParams();
  return (
    <MembersPage
      companyId={companyId}
      links={companyMemberLinks(companyId)}
      access={COMPANY_ADMIN_ACCESS}
    />
  );
}
