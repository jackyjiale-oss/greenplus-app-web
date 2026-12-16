import { z } from 'zod';

/** One row of `GET /admin/auth/roles`. The count is a number or a numeric string on the wire. */
export const roleListItemSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  isSystem: z.boolean(),
  permissionCount: z.coerce.number(),
  createdAt: z.string(),
});
