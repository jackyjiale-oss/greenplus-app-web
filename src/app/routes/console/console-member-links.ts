import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { paths } from '@/config/paths';
import { i18n } from '@/core/i18n';
import { companyQueryOptions } from '@/features/companies';
import type { MemberLinks } from '@/features/company-members';

/** The console's links for the shared member pages, under Companies › the company. */
export function consoleMemberLinks(companyId: string, companyName: string): MemberLinks {
  return {
    members: paths.console.companyMembers(companyId),
    member: (memberId) => paths.console.companyMember(companyId, memberId),
    parents: [
      { label: i18n.t('companies:list.title'), to: paths.console.companies() },
      { label: companyName, to: paths.console.company(companyId) },
    ],
  };
}

/**
 * The links for one company, named after it once it has loaded (its id until then). Memoised on the name and
 * the language, so the pages' column memos are not rebuilt on every render.
 */
export function useConsoleMemberLinks(companyId: string): MemberLinks {
  const { i18n: instance } = useTranslation('companies');
  const name = useQuery(companyQueryOptions(companyId)).data?.data.name ?? companyId;
  // The language is a dependency because the "Companies" crumb is translated when the links are built.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => consoleMemberLinks(companyId, name), [companyId, name, instance.language]);
}
