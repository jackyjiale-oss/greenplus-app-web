import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { Forbidden } from '@/components/ui/icons';

import { EmptyState } from './empty-state';
import type { BackLink } from './not-found-state';

interface ForbiddenStateProps {
  /** 1 when this view is the whole page (see EmptyState), 2 under the page's own h1 (default). */
  headingLevel?: 1 | 2;
  /** A way out, e.g. somewhere the user does have access. No link without it. */
  backTo?: BackLink;
}

/** "No permission" view, used by <RequirePermission> and <RequireCompanyMembership> (spec §7.1). */
export function ForbiddenState({ headingLevel, backTo }: ForbiddenStateProps) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={Forbidden}
      headingLevel={headingLevel}
      title={t('states.forbidden.title')}
      description={t('states.forbidden.description')}
      action={
        backTo ? (
          <Button asChild variant="outline">
            <Link to={backTo.to}>{backTo.label}</Link>
          </Button>
        ) : undefined
      }
    />
  );
}
