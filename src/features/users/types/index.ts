import type { z } from 'zod';

import type { userListItemSchema, userStatusSchema } from '../schemas/user';

export type UserListItem = z.infer<typeof userListItemSchema>;
export type UserStatus = z.infer<typeof userStatusSchema>;
