import type { z } from 'zod';

import type { roleListItemSchema } from '../schemas/role';

export type RoleListItem = z.infer<typeof roleListItemSchema>;
