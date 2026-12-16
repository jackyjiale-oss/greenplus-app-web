import type { z } from 'zod';

import type { companyAppModuleSchema, companyAppSchema } from '../schemas/company-app';
import type { companyDeviceSchema, deviceStatusSchema } from '../schemas/company-device';

export type CompanyApp = z.infer<typeof companyAppSchema>;
export type CompanyAppModule = z.infer<typeof companyAppModuleSchema>;

export type CompanyDevice = z.infer<typeof companyDeviceSchema>;
export type DeviceStatus = z.infer<typeof deviceStatusSchema>;
