import type { z } from 'zod';

import type {
  companyDatabaseSchema,
  companyDetailSchema,
  companyListItemSchema,
  companyStatusSchema,
} from '../schemas/company';

export type CompanyListItem = z.infer<typeof companyListItemSchema>;
export type CompanyStatus = z.infer<typeof companyStatusSchema>;
export type CompanyDetail = z.infer<typeof companyDetailSchema>;
export type CompanyDatabase = z.infer<typeof companyDatabaseSchema>;
