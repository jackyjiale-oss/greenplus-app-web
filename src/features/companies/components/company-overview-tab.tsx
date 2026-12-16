import type { QueryObserverResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
import { Can } from '@/core/auth';
import { formatDate, formatDateTime } from '@/lib/format';

import { CompanyStatusBadge } from './company-status-badge';
import { EditCompanyDialog } from './edit-company-dialog';
import type { CompanyWithEtag } from '../api/company';

/** The company's details, with Edit for those who may manage companies. */
export function CompanyOverviewTab({
  company,
  refetch,
}: {
  company: CompanyWithEtag;
  refetch: () => Promise<QueryObserverResult<CompanyWithEtag>>;
}) {
  const { t } = useTranslation('companies');
  const [editing, setEditing] = useState(false);
  const { data } = company;

  return (
    <div className="grid gap-6">
      <DetailList
        items={[
          { label: t('company.details.code'), value: data.code },
          { label: t('company.details.name'), value: data.name },
          { label: t('company.details.registrationNumber'), value: data.registrationNumber },
          { label: t('company.details.email'), value: data.email },
          { label: t('company.details.phoneNumber'), value: data.phoneNumber },
          { label: t('company.details.address'), value: data.address },
          {
            label: t('company.details.status'),
            value: <CompanyStatusBadge status={data.status} />,
          },
          ...(data.status === 'Disabled'
            ? [
                { label: t('company.details.reason'), value: data.statusReason },
                {
                  label: t('company.details.statusChanged'),
                  value: data.statusChangedAt
                    ? data.statusChangedBy
                      ? t('company.details.changedBy', {
                          when: formatDateTime(data.statusChangedAt),
                          who: data.statusChangedBy,
                        })
                      : formatDateTime(data.statusChangedAt)
                    : null,
                },
              ]
            : []),
          { label: t('company.details.created'), value: formatDate(data.createdAt) },
        ]}
      />
      <Can permission="cloudverify.company.manage">
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEditing(true);
            }}
          >
            {t('company.actions.edit')}
          </Button>
        </div>
        <EditCompanyDialog
          open={editing}
          onOpenChange={setEditing}
          company={company}
          refetch={refetch}
        />
      </Can>
    </div>
  );
}
