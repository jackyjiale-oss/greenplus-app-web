import type { HttpHandler } from 'msw';

import { adminFilesHandlers } from './handlers/admin-files';
import { auditTrailsHandlers } from './handlers/audit-trails';
import { authHandlers } from './handlers/auth';
import { authAdminHandlers } from './handlers/auth-admin';
import { companyAdminHandlers } from './handlers/company-admin';
import { consoleCompaniesHandlers } from './handlers/console-companies';
import { deliveriesHandlers } from './handlers/deliveries';
import { myCompaniesHandlers } from './handlers/my-companies';
import { serviceClientsHandlers } from './handlers/service-clients';
// plop:handlers-imports

/**
 * Every mock API handler, shared by the browser worker (dev, and the Docker demo once it exists) and the
 * test server. Features append theirs here; `pnpm gen feature` does it (docs/generators.md).
 */
export const handlers: HttpHandler[] = [
  ...authHandlers,
  ...myCompaniesHandlers,
  ...companyAdminHandlers,
  ...consoleCompaniesHandlers,
  ...authAdminHandlers,
  ...serviceClientsHandlers,
  ...auditTrailsHandlers,
  ...deliveriesHandlers,
  ...adminFilesHandlers,
  // plop:handlers
];
