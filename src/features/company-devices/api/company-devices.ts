import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  approveCompanyDevice,
  disableCompanyDevice,
  enableCompanyDevice,
  listCompanyDevices,
  rejectCompanyDevice,
} from '@/api/generated/endpoints/company-administration/company-administration';

import { companyDevicesSchema } from '../schemas/company-device';
import type { CompanyDevice, DeviceStatus } from '../types';

export const companyDevicesQueryKey = (companyId: string) =>
  ['company', companyId, 'devices'] as const;

/** The company's newest 200 devices, optionally of one status. Without a status: every status. */
export function companyDevicesQueryOptions(companyId: string, status?: DeviceStatus) {
  return queryOptions({
    queryKey: [...companyDevicesQueryKey(companyId), status ?? 'all'],
    queryFn: async ({ signal }): Promise<CompanyDevice[]> =>
      companyDevicesSchema.parse(
        await listCompanyDevices(companyId, status ? { status } : undefined, undefined, signal),
      ),
  });
}

/**
 * The four device actions. Each refreshes every device list of the company. A refusal of reject or
 * disable goes to the caller (the reason dialog shows it); approve and enable use the global toast.
 */
export function useDeviceAction(companyId: string) {
  const queryClient = useQueryClient();
  const onSettled = () =>
    queryClient.invalidateQueries({ queryKey: companyDevicesQueryKey(companyId) });

  const approve = useMutation({
    mutationFn: (device: CompanyDevice) =>
      approveCompanyDevice(companyId, device.memberId, device.id),
    onSettled,
  });
  const enable = useMutation({
    mutationFn: (device: CompanyDevice) =>
      enableCompanyDevice(companyId, device.memberId, device.id),
    onSettled,
  });
  const reject = useMutation({
    mutationFn: ({ device, reason }: { device: CompanyDevice; reason: string }) =>
      rejectCompanyDevice(companyId, device.memberId, device.id, { reason }),
    meta: { silent: true },
    onSettled,
  });
  const disable = useMutation({
    mutationFn: ({ device, reason }: { device: CompanyDevice; reason: string }) =>
      disableCompanyDevice(companyId, device.memberId, device.id, { reason }),
    meta: { silent: true },
    onSettled,
  });

  return {
    approve: (device: CompanyDevice) => approve.mutateAsync(device),
    enable: (device: CompanyDevice) => enable.mutateAsync(device),
    reject: (device: CompanyDevice, reason: string) => reject.mutateAsync({ device, reason }),
    disable: (device: CompanyDevice, reason: string) => disable.mutateAsync({ device, reason }),
    isPending: approve.isPending || enable.isPending,
  };
}
