import type { CompanyDevice } from '../types';

/** What to call a device in text: its model, else its name, else its hardware id. */
export const deviceLabel = (device: CompanyDevice): string =>
  device.model ?? device.deviceName ?? device.deviceId;

/** What to call the owner in text: the display name, else the email. */
export const memberLabel = (device: CompanyDevice): string =>
  device.displayName ?? device.email ?? '';

/** The device's own name in a list: its name, else its model, else its hardware id. */
export const deviceDisplayName = (device: CompanyDevice): string =>
  device.deviceName ?? device.model ?? device.deviceId;
