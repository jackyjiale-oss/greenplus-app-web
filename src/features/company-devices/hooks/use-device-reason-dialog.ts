import { useCallback, useState } from 'react';

import type { CompanyDevice } from '../types';

/** The device actions that ask for a reason first. */
export type DeviceReasonAction = 'reject' | 'disable';

export interface DeviceReasonRequest {
  device: CompanyDevice;
  action: DeviceReasonAction;
}

/** What `DeviceReasonDialog` needs; `useDeviceReasonDialog` returns it as `dialog`. */
export interface DeviceReasonDialogProps {
  companyId: string;
  /** The device and action being asked about; `undefined` closes the dialog. */
  request: DeviceReasonRequest | undefined;
  onClose: () => void;
}

/**
 * The state of one reason dialog for a whole device list. Keep it above the list, not in a row: a
 * refused reject or disable refetches the list first, and a row that drops out would unmount a dialog
 * it owned before the error could be shown. Pass `ask` to each row's `DeviceActions` as `onAsk`, and
 * spread `dialog` on one `DeviceReasonDialog` outside the list.
 */
export function useDeviceReasonDialog(companyId: string) {
  const [request, setRequest] = useState<DeviceReasonRequest>();
  const ask = useCallback((device: CompanyDevice, action: DeviceReasonAction) => {
    setRequest({ device, action });
  }, []);
  const onClose = useCallback(() => {
    setRequest(undefined);
  }, []);
  const dialog: DeviceReasonDialogProps = { companyId, request, onClose };
  return { ask, dialog };
}
