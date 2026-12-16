import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { Component } from './overview';

const view = () =>
  render(<Component />, { route: '/c/company-a', path: '/c/:companyId', auth: 'companyadmin' });

const appsUrl = apiUrl('/cloud-verify/companies/company-a/apps');

const app = (over: Record<string, unknown>) => ({
  id: 'capp-x',
  appCode: 'X',
  appName: 'Test app',
  databaseCode: 'MAIN',
  startDate: '2026-01-01',
  expiryDate: null,
  seatsUsed: 1,
  maxUsers: 5,
  status: 'Active',
  statusReason: null,
  modules: [],
  ...over,
});

describe('company overview', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows 26 members, 4 pending devices and 2 apps for Acme', async () => {
    view();
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Sdn Bhd' })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Members.*26/ })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Pending devices.*4/ })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Apps.*2/ })).toBeVisible();
  });

  it('the cards link to Members, Devices and Apps', async () => {
    view();
    expect(await screen.findByRole('link', { name: /Members/ })).toHaveAttribute(
      'href',
      '/c/company-a/members',
    );
    expect(await screen.findByRole('link', { name: /Pending devices/ })).toHaveAttribute(
      'href',
      '/c/company-a/devices',
    );
    expect(await screen.findByRole('link', { name: /^Apps/ })).toHaveAttribute(
      'href',
      '/c/company-a/apps',
    );
  });

  it('a failing member count shows a dash and Try again while the others load', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl('/cloud-verify/companies/company-a/members'), () =>
        HttpResponse.json({ title: 'boom' }, { status: 500 }),
      ),
    );
    view();
    expect(await screen.findByRole('link', { name: /Pending devices.*4/ })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Apps.*2/ })).toBeVisible();
    const retry = await screen.findByRole('button', { name: 'Try again: Members' });
    expect(screen.getByText('—')).toBeVisible();

    server.resetHandlers();
    await user.click(retry);
    expect(await screen.findByRole('link', { name: /Members.*26/ })).toBeVisible();
  });

  it('shows 200+ when the pending count is at the cap', async () => {
    const devices = Array.from({ length: 200 }, (_, i) => ({
      id: `d${i}`,
      memberId: 'm',
      userId: 'u',
      email: null,
      displayName: null,
      deviceId: `dev${i}`,
      platform: null,
      model: null,
      deviceName: `Phone ${i}`,
      requestedAt: '2026-12-01T00:00:00Z',
      lastSeenAt: '2026-12-01T00:00:00Z',
      status: 'Pending',
    }));
    server.use(
      http.get(apiUrl('/cloud-verify/companies/company-a/devices'), () =>
        HttpResponse.json(devices),
      ),
    );
    view();
    expect(await screen.findByRole('link', { name: /Pending devices.*200\+/ })).toBeVisible();
  });

  it('warns when an app expires within 30 days', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 16, 10, 0, 0));
    server.use(
      http.get(appsUrl, () =>
        HttpResponse.json([
          app({ id: 'a1', appName: 'Soon', expiryDate: '2026-12-26' }),
          app({ id: 'a2', appName: 'Today', expiryDate: '2026-12-16' }),
          app({ id: 'a3', appName: 'Later', expiryDate: '2027-03-01' }),
          app({ id: 'a4', appName: 'Gone', expiryDate: '2026-12-01' }),
          app({ id: 'a5', appName: 'Forever', expiryDate: null, maxUsers: null }),
        ]),
      ),
    );
    view();
    const row = async (name: string) =>
      (await screen.findByText(name)).closest('li') as HTMLElement;
    expect(within(await row('Soon')).getByText('Expires in 10 days')).toBeVisible();
    expect(within(await row('Today')).getByText('Expires today')).toBeVisible();
    expect(within(await row('Gone')).getByText('Expired')).toBeVisible();
    expect(within(await row('Later')).queryByText(/Expires in|Expired|today/)).toBeNull();
    expect(within(await row('Forever')).queryByText(/Expires in|Expired|today/)).toBeNull();
  });

  it('a failed background refetch keeps the last good numbers', async () => {
    const { queryClient } = view();
    expect(await screen.findByRole('link', { name: /Members.*26/ })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Pending devices.*4/ })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Apps.*2/ })).toBeVisible();

    server.use(
      http.get(apiUrl('/cloud-verify/companies/company-a/members'), () =>
        HttpResponse.json({ title: 'boom' }, { status: 500 }),
      ),
      http.get(apiUrl('/cloud-verify/companies/company-a/devices'), () =>
        HttpResponse.json({ title: 'boom' }, { status: 500 }),
      ),
      http.get(appsUrl, () => HttpResponse.json({ title: 'boom' }, { status: 500 })),
    );
    await queryClient.refetchQueries({ queryKey: ['company', 'company-a'] });
    await waitFor(() => {
      expect(
        queryClient
          .getQueryCache()
          .findAll({ queryKey: ['company', 'company-a'] })
          .every((q) => q.state.status === 'error'),
      ).toBe(true);
    });

    expect(screen.getByRole('link', { name: /Members.*26/ })).toBeVisible();
    expect(screen.getByRole('link', { name: /Pending devices.*4/ })).toBeVisible();
    expect(screen.getByRole('link', { name: /Apps.*2/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
    expect(screen.getByText('Warehouse')).toBeVisible();
  });

  it('shows the status of a disabled subscription', async () => {
    server.use(
      http.get(appsUrl, () =>
        HttpResponse.json([
          app({ id: 'a1', appName: 'Paused', status: 'Disabled', statusReason: 'Unpaid' }),
          app({ id: 'a2', appName: 'Running' }),
        ]),
      ),
    );
    view();
    const row = async (name: string) =>
      (await screen.findByText(name)).closest('li') as HTMLElement;
    expect(within(await row('Paused')).getByText('Disabled')).toBeVisible();
    expect(within(await row('Running')).queryByText('Disabled')).toBeNull();
  });
});
