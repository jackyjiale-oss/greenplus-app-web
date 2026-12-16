import type { CompanyDatabaseResponse } from '@/api/generated/model';

/** A database of a company's server: the `CompanyDatabaseResponse` fields plus its company; `version` feeds the ETag. */
export type MockDatabase = CompanyDatabaseResponse & { companyId: string; version: number };

const database = (
  companyId: string,
  id: string,
  code: string,
  databaseName: string,
  label: string,
): MockDatabase => ({ companyId, id, code, databaseName, label, isActive: true, version: 1 });

export const initialCompanyDatabases = (): MockDatabase[] => [
  database('company-a', 'db-acme-main', 'MAIN', 'ACME_MAIN', 'Main'),
  database('company-a', 'db-acme-hr', 'HR', 'ACME_HR', 'Payroll and HR'),
  database('company-b', 'db-beta-main', 'MAIN', 'BETA_MAIN', 'Main'),
];
