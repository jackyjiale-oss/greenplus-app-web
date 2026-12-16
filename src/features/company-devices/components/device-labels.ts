import type { CompanyDevice } from '../types';

/** What to call a device in text: its model, else its name, else its hardware id. */
export const deviceLabel = (device: CompanyDevice): string =>
  device.model ?? device.deviceName ?? device.deviceId;

/** What to call the owner in text: the display name, else the email. */
export const memberLabel = (device: CompanyDevice): string =>
  device.displayName ?? device.email ?? '';
