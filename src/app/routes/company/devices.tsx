import { useParams } from 'react-router';

import { paths } from '@/config/paths';
import { DevicesPage } from '@/features/company-devices';

/** `/c/:companyId/devices`: the company's device approval queue. */
export function Component() {
  const { companyId = '' } = useParams();
  return (
    <DevicesPage
      companyId={companyId}
      memberLink={(memberId) => paths.company.member(companyId, memberId)}
      canManage
    />
  );
}
