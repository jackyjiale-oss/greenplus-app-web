import type {
  CompanyAppResponse,
  CompanyDeviceListItemResponse,
  CompanyStatus,
  MemberType,
  ModuleItem,
} from '@/api/generated/model';

import { MOCK_USER_IDS } from './users';

/** A subscription of a company: the `CompanyAppResponse` fields plus its company; `seatsUsed` is computed. */
export type MockCompanyApp = Omit<CompanyAppResponse, 'seatsUsed'> & { companyId: string };

export interface MockCompanyMember {
  id: string;
  companyId: string;
  userId: string;
  email: string;
  displayName: string;
  memberType: MemberType;
  employeeCode: string | null;
  status: CompanyStatus;
  statusChangedAt: string | null;
  statusReason: string | null;
  createdAt: string;
}

/** One member's access to one subscribed app; the seat is the grant itself. */
export interface MockGrant {
  memberId: string;
  companyAppId: string;
  moduleIds: string[];
  expiryDate: string | null;
  grantedAt: string;
  grantedBy: string;
}

export type MockCompanyDevice = CompanyDeviceListItemResponse & {
  companyId: string;
  statusReason: string | null;
};

const pad = (n: number): string => String(n).padStart(2, '0');

/** Fixed timestamps, `offset` days after 2026-01-01 (never the clock: tests must be deterministic). */
const dayAt = (offset: number, hour = 9): string =>
  new Date(Date.UTC(2026, 0, 1 + offset, hour)).toISOString();

const module_ = (
  id: string,
  code: string,
  name: string,
  sortOrder: number,
  isActive = true,
): ModuleItem => ({ id, code, name, sortOrder, isActive });

export const initialCompanyApps = (): MockCompanyApp[] => [
  {
    companyId: 'company-a',
    id: 'capp-a-wh',
    appId: 'app-wh',
    appCode: 'WH',
    appName: 'Warehouse',
    databaseId: 'db-a-main',
    databaseCode: 'MAIN',
    startDate: '2026-01-01',
    expiryDate: '2027-01-01',
    maxUsers: 3,
    status: 'Active',
    statusReason: null,
    modules: [
      module_('mod-wh-receiving', 'RECEIVING', 'Receiving', 1),
      module_('mod-wh-picking', 'PICKING', 'Picking', 2),
      module_('mod-wh-stocktake', 'STOCKTAKE', 'Stocktake', 3, false),
    ],
  },
  {
    companyId: 'company-a',
    id: 'capp-a-hr',
    appId: 'app-hr',
    appCode: 'HR',
    appName: 'HR Mobile',
    databaseId: 'db-a-hr',
    databaseCode: 'HR',
    startDate: '2026-01-01',
    expiryDate: null,
    maxUsers: null,
    status: 'Active',
    statusReason: null,
    modules: [
      module_('mod-hr-leave', 'LEAVE', 'Leave', 1),
      module_('mod-hr-claims', 'CLAIMS', 'Claims', 2),
    ],
  },
  {
    companyId: 'company-b',
    id: 'capp-b-wh',
    appId: 'app-wh',
    appCode: 'WH',
    appName: 'Warehouse',
    databaseId: 'db-b-main',
    databaseCode: 'MAIN',
    startDate: '2026-01-01',
    expiryDate: null,
    maxUsers: 10,
    status: 'Active',
    statusReason: null,
    modules: [
      module_('mod-bwh-receiving', 'RECEIVING', 'Receiving', 1),
      module_('mod-bwh-picking', 'PICKING', 'Picking', 2),
    ],
  },
];

const userMember = (
  companyId: string,
  prefix: string,
  slug: string,
  n: number,
  domain: string,
): MockCompanyMember => ({
  id: `member-${prefix}-user${pad(n)}`,
  companyId,
  userId: `user-${slug}-${pad(n)}`,
  email: `user${pad(n)}@${domain}`,
  displayName: `User ${pad(n)}`,
  memberType: 'AppUser',
  employeeCode: `E${String(n).padStart(3, '0')}`,
  status: 'Active',
  statusChangedAt: null,
  statusReason: null,
  createdAt: dayAt(n + 1),
});

export const initialCompanyMembers = (): MockCompanyMember[] => {
  const acme = Array.from({ length: 24 }, (_, i) =>
    userMember('company-a', 'a', 'acme', i + 1, 'acme.test'),
  );
  const last = acme[23];
  if (last) {
    last.status = 'Disabled';
    last.statusReason = 'Left the company';
    last.statusChangedAt = dayAt(40);
  }
  const beta = [1, 2].map((n) => userMember('company-b', 'b', 'beta', n, 'beta.test'));
  return [
    {
      id: 'member-a-companyadmin',
      companyId: 'company-a',
      userId: MOCK_USER_IDS.companyadmin,
      email: 'companyadmin@example.com',
      displayName: 'Cara Companyadmin',
      memberType: 'CompanyAdmin',
      employeeCode: null,
      status: 'Active',
      statusChangedAt: null,
      statusReason: null,
      createdAt: dayAt(0),
    },
    {
      id: 'member-a-superadmin',
      companyId: 'company-a',
      userId: MOCK_USER_IDS.superadmin,
      email: 'superadmin@example.com',
      displayName: 'Sara Superadmin',
      memberType: 'AppUser',
      employeeCode: null,
      status: 'Active',
      statusChangedAt: null,
      statusReason: null,
      createdAt: dayAt(1),
    },
    ...acme,
    {
      id: 'member-b-companyadmin',
      companyId: 'company-b',
      userId: MOCK_USER_IDS.companyadmin,
      email: 'companyadmin@example.com',
      displayName: 'Cara Companyadmin',
      memberType: 'CompanyAdmin',
      employeeCode: null,
      status: 'Active',
      statusChangedAt: null,
      statusReason: null,
      createdAt: dayAt(0),
    },
    ...beta,
  ];
};

const grant = (memberId: string, companyAppId: string, moduleIds: string[]): MockGrant => ({
  memberId,
  companyAppId,
  moduleIds,
  expiryDate: null,
  grantedAt: dayAt(30),
  grantedBy: MOCK_USER_IDS.companyadmin,
});

const WH_MODULES = ['mod-wh-receiving', 'mod-wh-picking'];

export const initialMemberGrants = (): MockGrant[] => [
  grant('member-a-superadmin', 'capp-a-wh', WH_MODULES),
  grant('member-a-user01', 'capp-a-wh', WH_MODULES),
  grant('member-a-user02', 'capp-a-wh', ['mod-wh-receiving']),
  grant('member-a-user03', 'capp-a-hr', ['mod-hr-leave', 'mod-hr-claims']),
];

const device = (
  n: number,
  companyId: string,
  member: MockCompanyMember,
  status: MockCompanyDevice['status'],
  platform: string,
  model: string,
): MockCompanyDevice => ({
  id: `device-${companyId === 'company-a' ? 'a' : 'b'}-${pad(n)}`,
  companyId,
  memberId: member.id,
  userId: member.userId,
  email: member.email,
  displayName: member.displayName,
  deviceId: `hw-${companyId === 'company-a' ? 'a' : 'b'}-${pad(n)}`,
  platform,
  model,
  deviceName: `${member.displayName}'s ${model}`,
  status,
  statusReason:
    status === 'Rejected' ? 'Not a company device' : status === 'Disabled' ? 'Lost' : null,
  // Later rows are newer, so the newest-first list ends with the first fixture rows reversed.
  requestedAt: dayAt(60 + n, 8),
  lastSeenAt: dayAt(70 + n, 17),
});

export const initialCompanyDevices = (): MockCompanyDevice[] => {
  const members = initialCompanyMembers();
  const m = (id: string): MockCompanyMember => {
    const found = members.find((x) => x.id === id);
    if (!found) throw new Error(`Unknown mock member ${id}`);
    return found;
  };
  const a = 'company-a';
  return [
    device(1, a, m('member-a-user01'), 'Pending', 'Android', 'Pixel 8'),
    device(2, a, m('member-a-user01'), 'Pending', 'iOS', 'iPhone 15'),
    device(3, a, m('member-a-user05'), 'Pending', 'Android', 'Galaxy S24'),
    device(4, a, m('member-a-user06'), 'Pending', 'iOS', 'iPhone 14'),
    device(5, a, m('member-a-superadmin'), 'Approved', 'Android', 'Pixel 7'),
    device(6, a, m('member-a-user01'), 'Approved', 'Android', 'Galaxy A54'),
    device(7, a, m('member-a-user02'), 'Approved', 'iOS', 'iPhone 13'),
    device(8, a, m('member-a-user07'), 'Rejected', 'Android', 'Redmi Note 12'),
    device(9, a, m('member-a-user08'), 'Disabled', 'iOS', 'iPhone SE'),
    device(1, 'company-b', m('member-b-user01'), 'Pending', 'Android', 'Pixel 8'),
  ];
};
