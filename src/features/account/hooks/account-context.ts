import { createContext, use } from 'react';

interface AccountContextValue {
  /** The portal's sign-in path: tabs that end the session (Sessions) send the user there. */
  signOutTo: string;
}

export const AccountContext = createContext<AccountContextValue | null>(null);

/** What the account tabs share. Only usable under `AccountPage`. */
export function useAccountContext(): AccountContextValue {
  const value = use(AccountContext);
  if (!value) throw new Error('useAccountContext must be used inside <AccountPage>');
  return value;
}
