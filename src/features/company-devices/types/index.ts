import type { z } from 'zod';

import type { companyAppModuleSchema, companyAppSchema } from '../schemas/company-app';

export type CompanyApp = z.infer<typeof companyAppSchema>;
export type CompanyAppModule = z.infer<typeof companyAppModuleSchema>;
