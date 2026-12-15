import { useQueryClient } from '@tanstack/react-query';

import { env } from '@/config/env';
import { LoginPage, myCompaniesQueryOptions } from '@/features/auth';

import { DemoHint } from '../demo-hint';

/** `/login`: the company admin portal's sign-in. Open to anyone who administers at least one company. */
export function Component() {
  const queryClient = useQueryClient();
  return (
    <LoginPage
      portal="company"
      checkAccess={async () => (await queryClient.query(myCompaniesQueryOptions())).length > 0}
      demoHint={env.VITE_ENABLE_MOCKS ? <DemoHint /> : undefined}
    />
  );
}
