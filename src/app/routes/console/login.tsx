import { env } from '@/config/env';
import { LoginPage } from '@/features/auth';

import { DemoHint } from '../demo-hint';

/** `/console/login`: the staff console's sign-in. Open to anyone who holds a permission. */
export function Component() {
  return (
    <LoginPage
      portal="console"
      checkAccess={(user) => Promise.resolve(user.permissions.length > 0)}
      demoHint={env.VITE_ENABLE_MOCKS ? <DemoHint /> : undefined}
    />
  );
}
