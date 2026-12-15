import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { NoResults } from '@/components/ui/icons';

import { EmptyState } from './empty-state';

/** Where a state view's way out leads: the path, and the link's (translated) text. */
export interface BackLink {
  to: string;
  label: string;
}

interface NotFoundStateProps {
  title?: string;
  description?: string;
  /** 1 when this view is the whole page (see EmptyState), 2 under the page's own h1 (default). */
  headingLevel?: 1 | 2;
  /** A way out, e.g. the home of the portal the user is in. No link without it. */
  backTo?: BackLink;
}

/** "Not found" view, used by the 404 pages and by detail pages whose record doesn't exist. */
export function NotFoundState({ title, description, headingLevel, backTo }: NotFoundStateProps) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={NoResults}
      headingLevel={headingLevel}
      title={title ?? t('states.notFound.title')}
      description={description ?? t('states.notFound.description')}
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
