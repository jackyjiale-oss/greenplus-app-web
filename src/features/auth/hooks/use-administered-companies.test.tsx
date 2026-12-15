import { describe, expect, it } from 'vitest';

import { renderHook, waitFor } from '@/test/render';

import { useAdministeredCompanies } from './use-administered-companies';

describe('useAdministeredCompanies', () => {
  it('returns only active CompanyAdmin memberships', async () => {
    const { result } = renderHook(() => useAdministeredCompanies(), { auth: 'companyadmin' });
    await waitFor(() => {
      expect(result.current.companies).toBeDefined();
    });
    expect(result.current.companies?.map((c) => c.id)).toEqual(['company-a', 'company-b']);
    expect(result.current.companies?.[0]).toEqual({
      id: 'company-a',
      code: expect.any(String) as string,
      name: 'Acme Sdn Bhd',
    });
  });

  it('leaves out an AppUser membership', async () => {
    // superadmin is only an AppUser of company-a
    const { result } = renderHook(() => useAdministeredCompanies(), { auth: 'superadmin' });
    await waitFor(() => {
      expect(result.current.companies).toBeDefined();
    });
    expect(result.current.companies).toEqual([]);
  });

  it('does not fetch while signed out', async () => {
    const { result } = renderHook(() => useAdministeredCompanies(), { auth: 'anonymous' });
    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });
    expect(result.current.companies).toBeUndefined();
  });
});
