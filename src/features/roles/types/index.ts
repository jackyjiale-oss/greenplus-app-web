import type { z } from 'zod';

import type { permissionSchema, roleDetailSchema, roleListItemSchema } from '../schemas/role';

export type RoleListItem = z.infer<typeof roleListItemSchema>;

export type RoleDetail = z.infer<typeof roleDetailSchema>;
export type Permission = z.infer<typeof permissionSchema>;
