import type { z } from 'zod';

import type { userDetailSchema, userListItemSchema, userStatusSchema } from '../schemas/user';

export type UserListItem = z.infer<typeof userListItemSchema>;
export type UserStatus = z.infer<typeof userStatusSchema>;
export type UserDetail = z.infer<typeof userDetailSchema>;
