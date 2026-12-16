import type { z } from 'zod';

import type {
  auditTrailEntrySchema,
  entityChangeActionSchema,
  signInEntrySchema,
} from '../schemas/trail';

export type AuditTrailEntry = z.infer<typeof auditTrailEntrySchema>;
export type EntityChangeAction = z.infer<typeof entityChangeActionSchema>;
export type FieldChanges = AuditTrailEntry['changes'];
export type SignInEntry = z.infer<typeof signInEntrySchema>;
