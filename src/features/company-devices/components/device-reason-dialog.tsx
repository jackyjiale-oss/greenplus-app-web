import { useTranslation } from 'react-i18next';

import { ReasonDialog } from '@/components/ui/reason-dialog';
import { notify } from '@/core/notify';

import { deviceDisplayName, memberLabel } from './device-labels';
import { useDeviceAction } from '../api/company-devices';
import type { DeviceReasonDialogProps } from '../hooks/use-device-reason-dialog';

/** Asks why a device is rejected or disabled, sends it, and shows a refusal in place. */
export function DeviceReasonDialog({ companyId, request, onClose }: DeviceReasonDialogProps) {
  const { t } = useTranslation('companyDevices');
  const actions = useDeviceAction(companyId);
  const action = request?.action ?? 'reject';
  const device = request ? deviceDisplayName(request.device) : '';
  const member = request ? memberLabel(request.device, t('devices.unknownMember')) : '';

  return (
    <ReasonDialog
      open={request !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(`devices.dialog.${action}.title`)}
      description={t(`devices.dialog.${action}.description`, { device, member })}
      confirmLabel={t(`devices.actions.${action}`)}
      onConfirm={async (reason) => {
        if (!request) return;
        await actions[request.action](request.device, reason);
        notify.success(t(`devices.done.${request.action}`));
      }}
    />
  );
}
