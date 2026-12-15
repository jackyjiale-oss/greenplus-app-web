import { AuthLayout } from '@/components/layout';
import { CompanyPicker } from '@/features/auth';

import { RequirePortal, RequirePortalAuth } from '../../portal-guards';
import { companyPortal } from '../../portals';

/**
 * `/select-company`: the company admin portal's home, in the centred auth layout. The portal guard
 * shows its own page (in the same layout) to a user with no company, or when the companies query fails.
 */
export function Component() {
  return (
    <RequirePortalAuth portal={companyPortal}>
      <RequirePortal portal={companyPortal}>
        <AuthLayout>
          <CompanyPicker />
        </AuthLayout>
      </RequirePortal>
    </RequirePortalAuth>
  );
}
