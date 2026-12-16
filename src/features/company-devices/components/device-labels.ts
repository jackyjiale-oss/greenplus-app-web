import type { CompanyDevice } from '../types';

/** What to call a device, in a list and in text: its name, else its model, else its hardware id. */
export const deviceDisplayName = (device: CompanyDevice): string =>
  device.deviceName ?? device.model ?? device.deviceId;

/**
 * What to call the device's owner: the display name if not empty, else the email if not empty, else
 * `unknown` (the translated "Unknown member").
 */
export const memberLabel = (
  { displayName, email }: Pick<CompanyDevice, 'displayName' | 'email'>,
  unknown: string,
): string => {
  if (displayName) return displayName;
  if (email) return email;
  return unknown;
};
