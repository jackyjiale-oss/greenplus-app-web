import { z } from 'zod';

/** One module of a catalogue app. The API sends numbers as numbers or digit strings. */
export const catalogueModuleSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
});

/** One app of the catalogue (`GET /admin/cloud-verify/apps`). */
export const catalogueAppSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  sortOrder: z.coerce.number(),
  isActive: z.boolean(),
  minAppVersion: z.string().nullable(),
  latestAppVersion: z.string().nullable(),
  modules: z.array(catalogueModuleSchema),
});

export const catalogueAppsSchema = z.array(catalogueAppSchema);
