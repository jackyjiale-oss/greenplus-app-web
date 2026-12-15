import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { EmptyState } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { useAuth } from '@/core/auth';

import { consoleNavigation } from '../../navigation';

/** `/console`: one card per console area the user may open (the sidebar's entries other than Home). */
export function Component() {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const areas = consoleNavigation.filter(
    (item) =>
      item.to !== paths.console.home() && (!item.permission || hasPermission(item.permission)),
  );

  return (
    <>
      <PageHeader title={t('pages.consoleHome')} />
      {areas.length === 0 ? (
        <EmptyState description={t('consoleHome.noAreas')} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {areas.map((area) => (
            <li key={area.to}>
              <Link
                to={area.to}
                className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <Card className="h-full hover:bg-accent hover:text-accent-foreground">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <area.icon aria-hidden="true" className="size-4 shrink-0" />
                      {t(area.labelKey)}
                    </CardTitle>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
