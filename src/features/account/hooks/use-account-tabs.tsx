import { useTranslation } from 'react-i18next';

import type { EntityTab } from '@/components/ui/entity-tabs';

import { useAccountContext } from './account-context';
import { DevicesTab } from '../components/devices-tab';
import { PasswordForm } from '../components/password-form';
import { ProfileForm } from '../components/profile-form';
import { SecurityTab } from '../components/security-tab';
import { SessionsTab } from '../components/sessions-tab';

/**
 * The tabs of the account area, in order. Sessions and Devices hold cursor-paged lists that share the URL's
 * `?cursor=`, `?pageSize=` and `?sort=`; `AccountPage` passes `resetListParams` to `EntityTabs`, which drops
 * them on a tab switch. A tab that needs
 * `signOutTo` reads it with `useAccountContext()`.
 */
export function useAccountTabs(): EntityTab[] {
  const { t } = useTranslation('account');
  const { signOutTo } = useAccountContext();
  return [
    { id: 'profile', label: t('tabs.profile'), content: <ProfileForm /> },
    { id: 'password', label: t('tabs.password'), content: <PasswordForm /> },
    { id: 'security', label: t('tabs.security'), content: <SecurityTab /> },
    { id: 'sessions', label: t('tabs.sessions'), content: <SessionsTab signOutTo={signOutTo} /> },
    { id: 'devices', label: t('tabs.devices'), content: <DevicesTab /> },
  ];
}
