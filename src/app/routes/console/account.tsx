import { paths } from '@/config/paths';
import { AccountPage } from '@/features/account';

/** `/console/account`: the signed-in user's own profile and password. */
export function Component() {
  return <AccountPage signOutTo={paths.console.login()} />;
}
