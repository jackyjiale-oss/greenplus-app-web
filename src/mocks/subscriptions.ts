import type { CompanyAppResponse, ModuleItem } from '@/api/generated/model';

import { mockDb } from './db';
import type { MockCompanyApp } from './fixtures/company-admin';

export const seatsUsed = (companyAppId: string): number =>
  mockDb.memberGrants.filter((g) => g.companyAppId === companyAppId).length;

/** The modules a subscription bought, read from the catalogue (so an edit there shows here at once). */
export function moduleItemsOf(subscription: MockCompanyApp): ModuleItem[] {
  const app = mockDb.catalogueApps.find((a) => a.id === subscription.appId);
  return (app?.modules ?? [])
    .filter((m) => subscription.moduleIds.includes(m.id))
    .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder))
    .map(({ id, code, name, sortOrder, isActive }) => ({ id, code, name, sortOrder, isActive }));
}

/** The full `CompanyAppResponse`: app and database codes and the modules come from the catalogue and databases. */
export function toCompanyAppResponse(subscription: MockCompanyApp): CompanyAppResponse {
  const app = mockDb.catalogueApps.find((a) => a.id === subscription.appId);
  const database = mockDb.companyDatabases.find((d) => d.id === subscription.databaseId);
  return {
    id: subscription.id,
    appId: subscription.appId,
    appCode: app?.code ?? '',
    appName: app?.name ?? '',
    databaseId: subscription.databaseId,
    databaseCode: database?.code ?? '',
    startDate: subscription.startDate,
    expiryDate: subscription.expiryDate,
    maxUsers: subscription.maxUsers,
    seatsUsed: seatsUsed(subscription.id),
    status: subscription.status,
    statusReason: subscription.statusReason,
    modules: moduleItemsOf(subscription),
  };
}
