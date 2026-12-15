import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import type { MyCompanyResponse } from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { createTestQueryClient, render, screen, waitFor } from '@/test/render';

import { CompanySwitcher } from './company-switcher';
import { myCompaniesQueryKey } from '../api/my-companies';

const pick = async (name: string) => {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('combobox', { name: 'Company' }));
  await user.click(await screen.findByRole('option', { name }));
};

describe('CompanySwitcher', () => {
  it('lists the administered companies by name, with the current one selected', async () => {
    const user = userEvent.setup();
    render(<CompanySwitcher companyId="company-a" />, {
      auth: 'companyadmin',
      path: '/c/:companyId',
      route: '/c/company-a',
    });

    const switcher = await screen.findByRole('combobox', { name: 'Company' });
    expect(switcher).toHaveTextContent('Acme Sdn Bhd');
    await user.click(switcher);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Acme Sdn Bhd',
      'Beta Trading',
    ]);
  });

  it('keeps the sub-path under the new company', async () => {
    const { router } = render(<CompanySwitcher companyId="company-a" />, {
      auth: 'companyadmin',
      path: '/c/:companyId/account',
      route: '/c/company-a/account',
    });

    await pick('Beta Trading');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/c/company-b/account');
    });
  });

  it('drops the query and the hash, which belong to the old company', async () => {
    const { router } = render(<CompanySwitcher companyId="company-a" />, {
      auth: 'companyadmin',
      path: '/c/:companyId/account',
      route: '/c/company-a/account?q=1#x',
    });

    await pick('Beta Trading');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/c/company-b/account');
    });
    expect(router.state.location.search).toBe('');
    expect(router.state.location.hash).toBe('');
  });

  it("falls back to the new company's home from a page that belongs to the old company", async () => {
    // A record of company A (here an order) does not exist under company B.
    const { router } = render(<CompanySwitcher companyId="company-a" />, {
      auth: 'companyadmin',
      path: '/c/:companyId/orders/:orderId',
      route: '/c/company-a/orders/7',
      routes: [{ path: '/c/:companyId', element: <p>Company home</p> }],
    });

    await pick('Beta Trading');

    expect(await screen.findByText('Company home')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/c/company-b');
  });

  it('encodes the company id in the path', async () => {
    const companies: MyCompanyResponse[] = [
      { companyId: 'a', code: 'A', name: 'Company A', memberType: 'CompanyAdmin', isActive: true },
      {
        companyId: 'b/2',
        code: 'B',
        name: 'Company B',
        memberType: 'CompanyAdmin',
        isActive: true,
      },
    ];
    server.use(http.get(apiUrl('/cloud-verify/me/companies'), () => HttpResponse.json(companies)));
    const { router } = render(<CompanySwitcher companyId="a" />, {
      auth: 'companyadmin',
      path: '/c/:companyId/account',
      route: '/c/a/account',
    });

    await pick('Company B');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/c/b%2F2/account');
    });
  });

  it('is hidden when the user administers only one company', async () => {
    const one: MyCompanyResponse[] = [
      {
        companyId: 'company-a',
        code: 'ACME',
        name: 'Acme Sdn Bhd',
        memberType: 'CompanyAdmin',
        isActive: true,
      },
    ];
    server.use(http.get(apiUrl('/cloud-verify/me/companies'), () => HttpResponse.json(one)));
    const queryClient = createTestQueryClient();
    render(<CompanySwitcher companyId="company-a" />, {
      auth: 'companyadmin',
      path: '/c/:companyId',
      route: '/c/company-a',
      queryClient,
    });

    // Wait for the companies query to answer before asserting that nothing shows.
    await waitFor(() => {
      expect(queryClient.getQueryData(myCompaniesQueryKey)).toHaveLength(1);
    });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
