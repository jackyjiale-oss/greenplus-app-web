import { useTranslation } from 'react-i18next';

import { NotFoundState } from '@/components/feedback';
import { CardContent } from '@/components/ui/card';
import { paths } from '@/config/paths';

/**
 * The 404 page for a path outside both portals, in the centred auth layout. Signed in or not, the
 * company login sends the user on to wherever they may go.
 */
export function Component() {
  const { t } = useTranslation();
  return (
    <CardContent>
      <NotFoundState
        headingLevel={1}
        backTo={{ to: paths.company.login(), label: t('actions.goToSignIn') }}
      />
    </CardContent>
  );
}
