import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/layout';
import { EntityTabs } from '@/components/ui/entity-tabs';

import { AccountContext } from '../hooks/account-context';
import { useAccountTabs } from '../hooks/use-account-tabs';

export interface AccountPageProps {
  /** Where the portal's sign-in page is: tabs that end the session (Sessions) send the user there. */
  signOutTo: string;
}

function AccountTabs() {
  return <EntityTabs tabs={useAccountTabs()} resetListParams />;
}

/** `/console/account` and `/c/:companyId/account`: the signed-in user's own profile and security. */
export function AccountPage({ signOutTo }: AccountPageProps) {
  const { t } = useTranslation();
  const context = useMemo(() => ({ signOutTo }), [signOutTo]);
  return (
    <AccountContext value={context}>
      <div className="grid gap-6">
        <PageHeader title={t('pages.account')} />
        <AccountTabs />
      </div>
    </AccountContext>
  );
}
