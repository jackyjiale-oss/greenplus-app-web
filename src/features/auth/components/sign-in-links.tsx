import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { paths } from '@/config/paths';

const linkClass = 'text-primary underline-offset-4 hover:underline';

/** The two sign-in pages, for the end of a public email-link page. */
export function SignInLinks() {
  const { t } = useTranslation('auth');
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <Link to={paths.company.login()} className={linkClass}>
        {t('public.signIn')}
      </Link>
      <Link to={paths.console.login()} className={linkClass}>
        {t('public.staffSignIn')}
      </Link>
    </div>
  );
}

/** The state of a link that has no token, or has run out. */
export function InvalidLink() {
  const { t } = useTranslation('auth');
  return (
    <>
      <CardHeader>
        <CardTitle>
          <h1>{t('public.invalidLinkTitle')}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p role="alert" className="text-sm text-destructive">
          {t('public.invalidLink')}
        </p>
        <SignInLinks />
      </CardContent>
    </>
  );
}
