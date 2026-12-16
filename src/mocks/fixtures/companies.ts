export interface MockCompany {
  id: string;
  code: string;
  name: string;
  status: 'Active' | 'Disabled';
}

export const MOCK_COMPANIES: readonly MockCompany[] = [
  { id: 'company-a', code: 'ACME', name: 'Acme Sdn Bhd', status: 'Active' },
  { id: 'company-b', code: 'BETA', name: 'Beta Trading', status: 'Active' },
];
