import type { MemberType } from '@/api/generated/model';

import { MOCK_USER_IDS } from './users';

export interface MockCompany {
  id: string;
  code: string;
  name: string;
}

export interface MockMembership {
  userId: string;
  companyId: string;
  memberType: MemberType;
  isActive: boolean;
}

export const MOCK_COMPANIES: readonly MockCompany[] = [
  { id: 'company-a', code: 'ACME', name: 'Acme Sdn Bhd' },
  { id: 'company-b', code: 'BETA', name: 'Beta Trading' },
];

export const MOCK_MEMBERSHIPS: readonly MockMembership[] = [
  {
    userId: MOCK_USER_IDS.companyadmin,
    companyId: 'company-a',
    memberType: 'CompanyAdmin',
    isActive: true,
  },
  {
    userId: MOCK_USER_IDS.companyadmin,
    companyId: 'company-b',
    memberType: 'CompanyAdmin',
    isActive: true,
  },
  {
    userId: MOCK_USER_IDS.superadmin,
    companyId: 'company-a',
    memberType: 'AppUser',
    isActive: true,
  },
];
