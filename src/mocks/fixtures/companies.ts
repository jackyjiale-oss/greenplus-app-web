import type { CompanyStatus } from '@/api/generated/model';

import { MOCK_USER_IDS } from './users';

/** A company: the `CompanyResponse` fields (without its databases); `version` feeds the ETag. */
export interface MockCompany {
  id: string;
  code: string;
  name: string;
  registrationNumber: string | null;
  email: string | null;
  phoneNumber: string | null;
  address: string | null;
  status: CompanyStatus;
  statusChangedAt: string | null;
  statusChangedBy: string | null;
  statusReason: string | null;
  createdAt: string;
  /** Where the company's database server is. Never its login: the API does not return it, nor does the mock keep it. */
  server: { serverDisplay: string; secretChangedAt: string; secretChangedBy: string } | null;
  /** The ETag is `"company-<id>-<version>"`. */
  version: number;
}

/** Fixed timestamps, `offset` days after 2026-01-01 (never the clock: tests must be deterministic). */
export const dayAt = (offset: number, hour = 9): string =>
  new Date(Date.UTC(2026, 0, 1 + offset, hour)).toISOString();

const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * 25 companies: `company-a` and `company-b` (the ids and codes the other fixtures rely on), then
 * `company-01`..`company-23`. `company-07` is disabled. `createdAt` is one day apart.
 */
export const initialCompanies = (): MockCompany[] => {
  const generated = Array.from({ length: 23 }, (_, i): MockCompany => {
    const n = i + 1;
    const disabled = n === 7;
    return {
      id: `company-${pad(n)}`,
      code: `C${pad(n)}`,
      name: `Company ${pad(n)}`,
      registrationNumber: `2026010000${pad(n)}`,
      email: `info@company-${pad(n)}.test`,
      phoneNumber: null,
      address: null,
      status: disabled ? 'Disabled' : 'Active',
      statusChangedAt: disabled ? dayAt(40) : null,
      statusChangedBy: disabled ? MOCK_USER_IDS.superadmin : null,
      statusReason: disabled ? 'Contract ended' : null,
      createdAt: dayAt(n + 1),
      server: null,
      version: 1,
    };
  });
  return [
    {
      id: 'company-a',
      code: 'ACME',
      name: 'Acme Sdn Bhd',
      registrationNumber: '201901234567',
      email: 'info@acme.test',
      phoneNumber: '+60 3-1234 5678',
      address: '1 Jalan Acme, 50000 Kuala Lumpur',
      status: 'Active',
      statusChangedAt: null,
      statusChangedBy: null,
      statusReason: null,
      createdAt: dayAt(0),
      server: {
        serverDisplay: 'sql01.greenplus.test,1433',
        secretChangedAt: dayAt(10),
        secretChangedBy: MOCK_USER_IDS.superadmin,
      },
      version: 1,
    },
    {
      id: 'company-b',
      code: 'BETA',
      name: 'Beta Trading',
      registrationNumber: '202001098765',
      email: 'hello@beta.test',
      phoneNumber: '+60 4-9876 5432',
      address: 'Beta House, George Town, Penang',
      status: 'Active',
      statusChangedAt: null,
      statusChangedBy: null,
      statusReason: null,
      createdAt: dayAt(1),
      server: null,
      version: 1,
    },
    ...generated,
  ];
};
