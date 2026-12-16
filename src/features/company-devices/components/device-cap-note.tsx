import { useTranslation } from 'react-i18next';

/** The API returns at most this many devices. */
export const DEVICE_LIST_LIMIT = 200;

/** A muted note shown when a list reached the cap, so a reader knows older devices are not listed. */
export function DeviceCapNote({ count }: { count: number }) {
  const { t } = useTranslation('companyDevices');
  if (count < DEVICE_LIST_LIMIT) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {t('devices.capNote', { count: DEVICE_LIST_LIMIT })}
    </p>
  );
}
