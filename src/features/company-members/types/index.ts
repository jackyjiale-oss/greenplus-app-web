import type { z } from 'zod';

import type {
  companyMemberSchema,
  memberStatusSchema,
  memberTypeSchema,
} from '../schemas/company-member';

export type CompanyMember = z.infer<typeof companyMemberSchema>;
export type MemberType = z.infer<typeof memberTypeSchema>;
export type MemberStatus = z.infer<typeof memberStatusSchema>;
