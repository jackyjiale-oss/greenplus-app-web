import { useTranslation } from 'react-i18next';

import {
  DEMO_EMAILS,
  DEMO_MFA_CODE,
  DEMO_PASSWORD,
  DEMO_RECOVERY_CODE,
} from '@/mocks/fixtures/users';

/** The mock API's demo accounts, for the login pages. The route modules show it only when mocks are on. */
export function DemoHint() {
  const { t } = useTranslation('auth');
  return (
    <>
      {t('login.demoHint', {
        ...DEMO_EMAILS,
        password: DEMO_PASSWORD,
        code: DEMO_MFA_CODE,
        recoveryCode: DEMO_RECOVERY_CODE,
      })}
    </>
  );
}
