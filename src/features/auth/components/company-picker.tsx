import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';

import { Button } from '@/components/ui/button';
import { CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Company } from '@/components/ui/icons';
import { paths } from '@/config/paths';

import { useAdministeredCompanies } from '../hooks/use-administered-companies';

/**
 * `/select-company`: the company admin portal's home. A user with one company goes straight to it;
 * anyone else picks one. Mount it behind `RequirePortal(company)`, which handles no companies and a
 * failed query.
 */
export function CompanyPicker() {
  const { t } = useTranslation('auth');
  const { companies = [] } = useAdministeredCompanies();
  const [only] = companies;
  if (companies.length === 1 && only) return <Navigate to={paths.company.home(only.id)} replace />;

  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t('picker.title')}</h1>
        </CardTitle>
        <CardDescription>{t('picker.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {companies.map((company) => (
            <li key={company.id}>
              <Button asChild variant="outline" className="w-full justify-start">
                <Link to={paths.company.home(company.id)}>
                  <Company aria-hidden="true" />
                  <span className="truncate">{company.name}</span>
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </>
  );
}
