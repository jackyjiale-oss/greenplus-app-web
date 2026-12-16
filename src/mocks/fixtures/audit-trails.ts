import type { AuditTrailResponse } from '@/api/generated/model';

import { MOCK_USER_IDS } from './users';

export type MockAuditTrail = Omit<AuditTrailResponse, 'changes'> & {
  /** A JSON object keyed by property name, as the API sends it (never a string). */
  changes: Record<string, { old?: unknown; new?: unknown }>;
};

/** The newest entry; each older one is a minute earlier. */
const NEWEST_MS = Date.UTC(2026, 11, 10, 10, 0, 0);
const COUNT = 25;

type Spec = Pick<
  MockAuditTrail,
  'module' | 'entityType' | 'entityId' | 'action' | 'userId' | 'changes'
>;

/** The first four are fixed; the rest repeat, so every filter has something to match and something to drop. */
const HEAD: readonly Spec[] = [
  {
    module: 'cloudverify',
    entityType: 'Company',
    entityId: 'company-a',
    action: 'Updated',
    userId: MOCK_USER_IDS.superadmin,
    changes: { Name: { old: 'Acme', new: 'Acme Sdn Bhd' } },
  },
  {
    module: 'cloudverify',
    entityType: 'CompanyServer',
    entityId: 'server-acme',
    action: 'Updated',
    userId: MOCK_USER_IDS.superadmin,
    changes: { ConnectionStringEncrypted: { old: '****', new: '****' } },
  },
  {
    module: 'auth',
    entityType: 'User',
    entityId: MOCK_USER_IDS.user,
    action: 'Created',
    userId: MOCK_USER_IDS.staff,
    changes: {
      Email: { new: 'user@example.com' },
      DisplayName: { new: 'Una User' },
      Status: { new: 'Active' },
    },
  },
  {
    module: 'auth',
    entityType: 'Role',
    entityId: 'role-support',
    action: 'SoftDeleted',
    userId: MOCK_USER_IDS.superadmin,
    changes: { IsDeleted: { old: false, new: true } },
  },
];

const CYCLE: readonly Spec[] = [
  {
    module: 'cloudverify',
    entityType: 'Company',
    entityId: 'company-b',
    action: 'Updated',
    userId: MOCK_USER_IDS.staff,
    changes: { Status: { old: 'Active', new: 'Disabled' } },
  },
  {
    module: 'auth',
    entityType: 'User',
    entityId: MOCK_USER_IDS.companyadmin,
    action: 'Updated',
    userId: MOCK_USER_IDS.superadmin,
    changes: {
      DisplayName: { old: 'Chris Admin', new: 'Chris Companyadmin' },
      Locale: { old: 'en', new: 'ms' },
    },
  },
  {
    module: 'auth',
    entityType: 'Role',
    entityId: 'role-support',
    action: 'Updated',
    userId: null,
    changes: { Description: { old: null, new: 'Answers support requests' } },
  },
];

/** 25 entries, newest first. */
export const initialAuditTrails = (): MockAuditTrail[] =>
  Array.from({ length: COUNT }).flatMap((_, index) => {
    const spec = HEAD[index] ?? CYCLE[(index - HEAD.length) % CYCLE.length];
    if (!spec) return [];
    return [
      {
        id: COUNT - index,
        changeSetId: `changeset-${String(COUNT - index)}`,
        occurredAt: new Date(NEWEST_MS - index * 60_000).toISOString(),
        sessionId: null,
        traceId: `trace-audit-${String(COUNT - index)}`,
        ...spec,
      },
    ];
  });
