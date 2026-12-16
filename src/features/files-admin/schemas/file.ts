import { z } from 'zod';

/** One row of `GET /admin/files`. 64-bit numbers arrive as numbers or digit strings; width and height are null off images. */
export const adminFileSchema = z.looseObject({
  id: z.string(),
  ownerUserId: z.string(),
  fileName: z.string(),
  contentType: z.string(),
  kind: z.string(),
  status: z.string(),
  sizeBytes: z.coerce.number(),
  width: z.coerce.number().nullable(),
  height: z.coerce.number().nullable(),
  hasThumbnail: z.boolean(),
  createdAt: z.string(),
});
