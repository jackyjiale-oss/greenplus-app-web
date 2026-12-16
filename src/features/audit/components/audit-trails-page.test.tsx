import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { mockDb } from '@/mocks/db';
import { initialAuditTrails } from '@/mocks/fixtures/audit-trails';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { AuditTrailsPage } from './audit-trails-page';

const renderPage = (search = '') =>
  render(<AuditTrailsPage />, {
    auth: 'superadmin',
    route: `/console/audit/trails${search}`,
    path: '/console/audit/trails',
    routes: [{ path: '/console/users/:userId', element: <p>User page</p> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);
const all = initialAuditTrails();

describe('audit trail page', () => {
  afterEach(() => {
    server.events.removeAllListeners();
  });

  it('lists the trail newest first and filters by entity type Company', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('25 total');
    expect(dataRows()[0]).toHaveTextContent('CloudVerify');
    expect(dataRows()[0]).toHaveTextContent('company-a');
    expect(dataRows()[0]).toHaveTextContent('Updated');
    expect(screen.getAllByText('CompanyServer').length).toBeGreaterThan(0);

    await user.type(screen.getByRole('textbox', { name: 'Entity type' }), 'Company');
    const expected = all.filter((e) => e.entityType === 'Company').length;
    await screen.findByText(`${expected} total`);
    expect(screen.queryByText('CompanyServer')).not.toBeInTheDocument();
    expect(router.state.location.search).toContain('entityType=Company');
  });

  it('Show changes lists Name from Acme to Acme Sdn Bhd, and keeps it open when another row opens', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('25 total');
    const toggles = screen.getAllByRole('button', { name: 'Show changes' });
    await user.click(toggles[0]!);
    const first = dataRows()[0]!;
    expect(within(first).getByText('Acme Sdn Bhd')).toBeVisible();
    expect(within(first).getByText('Acme')).toBeVisible();
    expect(within(first).getByText('Name')).toBeVisible();

    await user.click(screen.getAllByRole('button', { name: 'Show changes' })[0]!);
    expect(screen.getAllByRole('button', { name: 'Hide changes' })).toHaveLength(2);
    expect(within(dataRows()[0]!).getByText('Acme Sdn Bhd')).toBeVisible();
  });

  it('a masked value shows as Hidden, never the stored text', async () => {
    const user = userEvent.setup();
    renderPage('?entityType=CompanyServer');
    await screen.findByText('1 total');
    await user.click(screen.getByRole('button', { name: 'Show changes' }));
    expect(screen.getAllByText('Hidden')).toHaveLength(2);
    expect(screen.queryByText('****')).not.toBeInTheDocument();
  });

  it('a To date before From is refused before sending', async () => {
    const requests: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/admin/audit/trails')) requests.push(request.url);
    });
    renderPage('?from=2026-12-10&to=2026-12-05');
    expect(await screen.findByText('To must not be earlier than From.')).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(requests).toEqual([]);
    expect(screen.queryByText('25 total')).not.toBeInTheDocument();
  });

  it('To = 10 December still returns an entry from 12:00 local on the 10th', async () => {
    const base = mockDb.auditTrails[0]!;
    mockDb.auditTrails.push({
      ...base,
      id: 999,
      entityId: 'noon-entry',
      occurredAt: new Date(2026, 11, 10, 12, 0).toISOString(),
    });
    renderPage('?entityId=noon-entry&from=2026-12-10&to=2026-12-10');
    await screen.findByText('1 total');
    expect(dataRows()[0]).toHaveTextContent('noon-entry');
  });

  it('a user id links to the user only with auth.user.view', async () => {
    renderPage();
    await screen.findByText('25 total');
    expect(screen.getAllByRole('link', { name: 'user-superadmin' })[0]).toHaveAttribute(
      'href',
      '/console/users/user-superadmin',
    );
  });

  it('a user id is plain text without auth.user.view', async () => {
    server.use(mePermissions(['audit.trails.view']));
    renderPage();
    await screen.findByText('25 total');
    await waitFor(() => {
      expect(screen.getAllByText('user-superadmin').length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('link', { name: 'user-superadmin' })).not.toBeInTheDocument();
  });
});
