import { useTranslation } from 'react-i18next';

import type { EntityTab } from '@/components/ui/entity-tabs';

import { PasswordForm } from '../components/password-form';
import { ProfileForm } from '../components/profile-form';

/**
 * The tabs of the account area, in order. Tasks 16 and 17 add Security, Sessions and Devices by appending
 * here; A tab reads `signOutTo` from `useAccountContext()`.
 */
export function useAccountTabs(): EntityTab[] {
  const { t } = useTranslation('account');
  return [
    { id: 'profile', label: t('tabs.profile'), content: <ProfileForm /> },
    { id: 'password', label: t('tabs.password'), content: <PasswordForm /> },
  ];
}
