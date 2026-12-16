import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { notify } from '@/core/notify';

import { useDeviceAction } from '../api/company-devices';
import type { CompanyDevice } from '../types';
import { deviceLabel, memberLabel } from './device-labels';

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
}

/** The buttons that fit a device's status. Reject and disable ask for a reason first. */
export function DeviceActions({ device, companyId }: DeviceActionsProps) {
  const { t } = useTranslation('companyDevices');
  const actions = useDeviceAction(companyId);
  const [asking, setAsking] = useState<'reject' | 'disable'>();

  const name = deviceLabel(device);
  const member = memberLabel(device);

  const runDirect = async (action: 'approve' | 'enable') => {
    try {
      await actions[action](device);
      notify.success(t(`devices.done.${action}`));
    } catch {
      // The global mutation handler has shown the error.
    }
  };

  const confirmReason = async (reason: string) => {
    if (!asking) return;
    await actions[asking](device, reason);
    notify.success(t(`devices.done.${asking}`));
  };

  return (
    <div className="flex flex-wrap gap-2">
      {ACTIONS[device.status].map((action) => {
        const label = t(`devices.actions.${action}`);
        const ask = action === 'reject' || action === 'disable';
        return (
          <Button
            key={action}
            size="sm"
            variant={ask ? 'outline' : 'default'}
            disabled={actions.isPending}
            aria-label={t('devices.actions.label', { action: label, device: name, member })}
            onClick={() => {
              if (ask) setAsking(action);
              else void runDirect(action);
            }}
          >
            {label}
          </Button>
        );
      })}
      <ReasonDialog
        open={asking !== undefined}
        onOpenChange={(open) => {
          if (!open) setAsking(undefined);
        }}
        title={t(`devices.dialog.${asking ?? 'reject'}.title`)}
        description={t(`devices.dialog.${asking ?? 'reject'}.description`, {
          device: name,
          member,
        })}
        confirmLabel={t(`devices.actions.${asking ?? 'reject'}`)}
        onConfirm={confirmReason}
      />
    </div>
  );
}
