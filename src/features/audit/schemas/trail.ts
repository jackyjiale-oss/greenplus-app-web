import { z } from 'zod';

import { ENTITY_CHANGE_ACTIONS } from '../constants';

export const entityChangeActionSchema = z.enum(ENTITY_CHANGE_ACTIONS);

/** One property's change: a side is missing when the entity had no value then (a creation has no `old`). */
const fieldChangeSchema = z.looseObject({
  old: z.unknown().optional(),
  new: z.unknown().optional(),
});

/** One row of `GET /admin/audit/trails`. `changes` is a JSON object keyed by property name. */
export const auditTrailEntrySchema = z.looseObject({
  id: z.coerce.string(),
  changeSetId: z.string(),
  occurredAt: z.string(),
  userId: z.string().nullable(),
  module: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  action: z.string(),
  changes: z.record(z.string(), fieldChangeSchema),
});

/** One row of `GET /admin/auth/audit-logs`. */
export const signInEntrySchema = z.looseObject({
  id: z.coerce.string(),
  occurredAt: z.string(),
  userId: z.string().nullable(),
  eventType: z.string(),
  succeeded: z.boolean(),
  failureReason: z.string().nullable(),
  attemptedIdentifier: z.string().nullable(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  details: z.string().nullable(),
});
