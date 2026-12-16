import type { z } from 'zod';

import type { Crumb } from '@/components/layout';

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

/** Where the member pages link to, so the company portal and the staff console can share them. */
export interface MemberLinks {
  members: string;
  member: (memberId: string) => string;
  /** Crumbs shown before "Members", e.g. Companies › Acme Sdn Bhd in the console. */
  parents?: Crumb[];
}

/** What the viewer may do on the member pages. The API stays the authority. */
export interface MemberAccess {
  /** Add, disable and enable members; grant, edit and remove apps; act on devices. */
  canManage: boolean;
  /** Also add a CompanyAdmin, and disable or enable one (never yourself). */
  canManageAdmins: boolean;
}

export const COMPANY_ADMIN_ACCESS: MemberAccess = { canManage: true, canManageAdmins: false };
