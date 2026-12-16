import type { HttpHandler } from 'msw';

import { authHandlers } from './handlers/auth';
import { companyAdminHandlers } from './handlers/company-admin';
import { consoleCompaniesHandlers } from './handlers/console-companies';
import { myCompaniesHandlers } from './handlers/my-companies';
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
  // plop:handlers
];
