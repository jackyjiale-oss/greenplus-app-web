import type { z } from 'zod';

import type { companyListItemSchema, companyStatusSchema } from '../schemas/company';

export type CompanyListItem = z.infer<typeof companyListItemSchema>;
export type CompanyStatus = z.infer<typeof companyStatusSchema>;
