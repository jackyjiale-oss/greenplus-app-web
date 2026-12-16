import type { z } from 'zod';

import type { catalogueAppSchema, catalogueModuleSchema } from '../schemas/app';

export type CatalogueApp = z.infer<typeof catalogueAppSchema>;
export type CatalogueModule = z.infer<typeof catalogueModuleSchema>;
