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

/** What the create and edit forms ask for. The description may be empty. */
export const roleFormSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500),
});
export type RoleFormValues = z.infer<typeof roleFormSchema>;

/** A permission a role holds, as `GET /admin/auth/roles/{id}` lists it. */
const heldPermissionSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  isDeprecated: z.boolean(),
});

/** `GET /admin/auth/roles/{id}`: the role and the permissions it holds. */
export const roleDetailSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  isSystem: z.boolean(),
  createdAt: z.string(),
  permissions: z.array(heldPermissionSchema),
});

/** One row of `GET /admin/auth/permissions`. */
export const permissionSchema = z.looseObject({
  id: z.string(),
  code: z.string(),
  module: z.string(),
  name: z.string(),
  description: z.string(),
  isDeprecated: z.boolean(),
});
