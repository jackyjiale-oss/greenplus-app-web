import { AuthLayout } from '@/components/layout';
import { CompanyPicker } from '@/features/auth';

import { RequirePortal, RequirePortalAuth } from '../../portal-guards';
import { companyPortal } from '../../portals';

/**
 * `/select-company`: the company admin portal's home, in the centred auth layout. The portal guard
 * answers a user with no company, or a failed companies query, inside the same layout.
 */
export function Component() {
  return (
    <RequirePortalAuth portal={companyPortal}>
      <AuthLayout>
        <RequirePortal portal={companyPortal}>
          <CompanyPicker />
        </RequirePortal>
      </AuthLayout>
    </RequirePortalAuth>
  );
}
