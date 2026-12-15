import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { useSessionStore } from '@/stores/session-store';
import { act, renderHook, waitFor } from '@/test/render';

import { useLogin } from './generated/endpoints/auth/auth';
import { useListMyCompanies } from './generated/endpoints/cloud-verification/cloud-verification';

describe('Orval-generated client', () => {
  it('keeps a signed-in session when a generated login is refused, like the hand-written strategy', async () => {
    const { result } = renderHook(() => useLogin(), { auth: 'superadmin' });
    await waitFor(() => {
      expect(useSessionStore.getState().status).toBe('authenticated');
      expect(result.current).toBeTruthy();
    });
    // Counted from here: the bootstrap's own refresh (the stored refresh token) is not the subject.
    const calls = { login: 0, refresh: 0 };
    server.use(
      mock.post(apiUrl('/auth/login'), () => {
        calls.login += 1;
        return HttpResponse.json({ code: 'INVALID_CREDENTIALS' }, { status: 401 });
      }),
      mock.post(apiUrl('/auth/token/refresh'), () => {
        calls.refresh += 1;
        return undefined; // counted, then answered by the mock API
      }),
    );

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          data: { email: 'superadmin@example.com', password: 'wrong' },
        }),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
    });

    // One request: the 401 is the answer to the password, not an expired session to refresh.
    expect(calls).toEqual({ login: 1, refresh: 0 });
    expect(useSessionStore.getState().status).toBe('authenticated');
  });

  it("fetches the signed-in user's companies from the path without the /api/v1 prefix", async () => {
    const companies = [
      {
        companyId: '11111111-1111-1111-1111-111111111111',
        code: 'ACME',
        name: 'Acme',
        memberType: 'CompanyAdmin',
        isActive: true,
      },
    ];
    server.use(mock.get(apiUrl('/cloud-verify/me/companies'), () => HttpResponse.json(companies)));

    const { result } = renderHook(() => useListMyCompanies(), { auth: 'superadmin' });

    await waitFor(() => {
      expect(result.current.data).toEqual(companies);
    });
  });
});
