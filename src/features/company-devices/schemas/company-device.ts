import { z } from 'zod';

export const DEVICE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Disabled'] as const;
export const deviceStatusSchema = z.enum(DEVICE_STATUSES);

/** One device of a company member (`GET /cloud-verify/companies/{companyId}/devices`). */
export const companyDeviceSchema = z.looseObject({
  /** The device record's id: the `{deviceId}` of the action endpoints. */
  id: z.string(),
  memberId: z.string(),
  userId: z.string(),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  deviceId: z.string(),
  platform: z.string().nullable(),
  model: z.string().nullable(),
  deviceName: z.string().nullable(),
  status: deviceStatusSchema,
  requestedAt: z.string(),
  lastSeenAt: z.string(),
});

export const companyDevicesSchema = z.array(companyDeviceSchema);
