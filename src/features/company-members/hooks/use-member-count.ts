import { useQuery } from '@tanstack/react-query';

import { membersQueryOptions } from '../api/members';

/** How many members the company has (the page's `totalCount`). `undefined` until loaded. */
export function useMemberCount(companyId: string) {
  const query = useQuery(membersQueryOptions(companyId, { pageSize: 10, includeTotalCount: true }));
  return { count: query.data?.totalCount ?? undefined, query };
}
