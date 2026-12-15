import { useTranslation } from 'react-i18next';
import { type Params, useLocation, useMatches, useNavigate } from 'react-router';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { paths } from '@/config/paths';

import { useAdministeredCompanies } from '../hooks/use-administered-companies';

/**
 * The same page under `nextId`: `/c/a/account` becomes `/c/b/account`. A page that belongs to the
 * current company (a route with a parameter besides `companyId`, such as a record id, or the not-found
 * splat) does not exist under another one, so it falls back to that company's home.
 */
function samePageUnder(
  nextId: string,
  { pathname, companyId, params }: { pathname: string; companyId: string; params: Params },
): string {
  const home = paths.company.home(nextId);
  const currentHome = paths.company.home(companyId);
  const ownsRecord = Object.keys(params).some((name) => name !== 'companyId');
  if (ownsRecord || !pathname.startsWith(currentHome)) return home;
  // Only the path carries over: the query and hash (filters, a selected tab) belong to the old company.
  const subPath = pathname.slice(currentHome.length);
  return subPath === '' || subPath.startsWith('/') ? `${home}${subPath}` : home;
}

/**
 * Header control of the company admin portal: switches to another administered company, staying on the
 * same page. Hidden for a user who administers only one company.
 */
export function CompanySwitcher({ companyId }: { companyId: string }) {
  const { t } = useTranslation('auth');
  const { companies } = useAdministeredCompanies();
  const { pathname } = useLocation();
  const matches = useMatches();
  const navigate = useNavigate();
  if (!companies || companies.length < 2) return null;

  const params = matches.at(-1)?.params ?? {};

  return (
    <Select
      value={companyId}
      onValueChange={(nextId) => {
        if (nextId === companyId) return;
        void navigate(samePageUnder(nextId, { pathname, companyId, params }));
      }}
    >
      <SelectTrigger size="sm" aria-label={t('switcher.label')} className="w-48 max-w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {companies.map((company) => (
          <SelectItem key={company.id} value={company.id}>
            {company.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
