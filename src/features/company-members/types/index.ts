import type { z } from 'zod';

import type {
  companyMemberDetailSchema,
  companyMemberSchema,
  memberGrantSchema,
  memberStatusSchema,
  memberTypeSchema,
} from '../schemas/company-member';

export type CompanyMember = z.infer<typeof companyMemberSchema>;
export type MemberType = z.infer<typeof memberTypeSchema>;
export type MemberStatus = z.infer<typeof memberStatusSchema>;
export type CompanyMemberDetail = z.infer<typeof companyMemberDetailSchema>;
export type MemberGrant = z.infer<typeof memberGrantSchema>;
