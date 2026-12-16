import type { ServiceClientResponse } from '@/api/generated/model';

/**
 * A service client as the mock keeps it. There is no secret field on purpose: the mock, like the API, keeps
 * only when the secret last changed, and hands the secret out once, in the create or rotate answer.
 */
export type MockServiceClient = ServiceClientResponse;

export const initialServiceClients = (): MockServiceClient[] => [
  {
    id: 'sc-erp-backend',
    clientId: 'erp-backend',
    name: 'ERP backend',
    isActive: true,
    secretRotatedAt: '2026-11-02T08:30:00.000Z',
  },
  {
    id: 'sc-report-worker',
    clientId: 'report-worker',
    name: 'Report worker',
    isActive: false,
    secretRotatedAt: '2026-09-14T03:10:00.000Z',
  },
];
