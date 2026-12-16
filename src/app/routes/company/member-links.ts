import { paths } from '@/config/paths';
import type { MemberLinks } from '@/features/company-members';

/** The company portal's links for the shared member pages. */
export function companyMemberLinks(companyId: string): MemberLinks {
  return {
    members: paths.company.members(companyId),
    member: (memberId) => paths.company.member(companyId, memberId),
  };
}
