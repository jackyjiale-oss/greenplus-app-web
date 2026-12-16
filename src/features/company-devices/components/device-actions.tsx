import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { notify } from '@/core/notify';

import { useDeviceAction } from '../api/company-devices';
import { type DeviceReasonAction, useDeviceReasonDialog } from '../hooks/use-device-reason-dialog';
import type { CompanyDevice } from '../types';
import { deviceDisplayName, memberLabel } from './device-labels';
import { DeviceReasonDialog } from './device-reason-dialog';

type Action = 'approve' | 'reject' | 'disable' | 'enable';

const ACTIONS: Record<CompanyDevice['status'], Action[]> = {
  Pending: ['approve', 'reject'],
  Approved: ['disable'],
  Rejected: ['approve'],
  Disabled: ['enable', 'approve'],
};

export interface DeviceActionsProps {
  device: CompanyDevice;
  companyId: string;
  /**
   * Asks for the reason of a reject or disable. A list passes the `ask` of its own
   * `useDeviceReasonDialog`, so a refetch that drops this row cannot close the dialog. Without it, the
   * buttons keep a dialog of their own.
   */
  onAsk?: (device: CompanyDevice, action: DeviceReasonAction) => void;
}

/** The buttons that fit a device's status. Reject and disable ask for a reason first. */
export function DeviceActions({ device, companyId, onAsk }: DeviceActionsProps) {
  const { t } = useTranslation('companyDevices');
  const actions = useDeviceAction(companyId);
  const own = useDeviceReasonDialog(companyId);
  const ask = onAsk ?? own.ask;

  const name = deviceDisplayName(device);
  const member = memberLabel(device, t('devices.unknownMember'));

  const runDirect = async (action: 'approve' | 'enable') => {
    try {
      await actions[action](device);
      notify.success(t(`devices.done.${action}`));
    } catch {
      // The global mutation handler has shown the error.
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {ACTIONS[device.status].map((action) => {
        const label = t(`devices.actions.${action}`);
        const asks = action === 'reject' || action === 'disable';
        return (
          <Button
            key={action}
            size="sm"
            variant={asks ? 'outline' : 'default'}
            disabled={actions.isPending}
            aria-label={t('devices.actions.label', { action: label, device: name, member })}
            onClick={() => {
              if (action === 'reject' || action === 'disable') ask(device, action);
              else void runDirect(action);
            }}
          >
            {label}
          </Button>
        );
      })}
      {onAsk ? null : <DeviceReasonDialog {...own.dialog} />}
    </div>
  );
}
