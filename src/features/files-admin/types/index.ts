import type { z } from 'zod';

import type { adminFileSchema } from '../schemas/file';

export type AdminFile = z.infer<typeof adminFileSchema>;
