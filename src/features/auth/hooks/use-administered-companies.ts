import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/core/auth';

import { myCompaniesQueryOptions } from '../api/my-companies';
import type { AdministeredCompany } from '../types';

/**
 * The companies the signed-in user administers. Not fetched while signed out. `isPending` is true
 * only while the first answer is awaited, and `error` is set when it failed (never read as "none").
 */
export function useAdministeredCompanies(): {
  companies: AdministeredCompany[] | undefined;
  isPending: boolean;
  error: unknown;
  refetch: () => void;
} {
  const { isAuthenticated } = useAuth();
  const query = useQuery({ ...myCompaniesQueryOptions(), enabled: isAuthenticated });
  return {
    companies: query.data,
    isPending: isAuthenticated && query.isPending,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}
