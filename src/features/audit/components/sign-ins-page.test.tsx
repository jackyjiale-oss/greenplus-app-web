import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  AUTH_EVENT_TYPES as MOCK_EVENT_TYPES,
  initialAuthAuditLogs,
} from '@/mocks/fixtures/auth-audit';
import { render, screen, within } from '@/test/render';

import { AUTH_EVENT_TYPES } from '../constants';
import { SignInsPage } from './sign-ins-page';

const renderPage = (search = '') =>
  render(<SignInsPage />, {
    auth: 'superadmin',
    route: `/console/audit/sign-ins${search}`,
    path: '/console/audit/sign-ins',
    routes: [{ path: '/console/users/:userId', element: <p>User page</p> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);
const all = initialAuthAuditLogs();

describe('sign-in log page', () => {
  it('offers the same event types as the mock accepts', () => {
    expect([...AUTH_EVENT_TYPES]).toEqual([...MOCK_EVENT_TYPES]);
  });

  it('shows failed sign-ins only with Result Failed', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('30 total');
    await user.click(screen.getByRole('combobox', { name: 'Result' }));
    await user.click(await screen.findByRole('option', { name: 'Failed' }));
    const failed = all.filter((l) => !l.succeeded).length;
    await screen.findByText(`${failed} total`);
    for (const row of dataRows()) expect(within(row).getByText('Failed')).toBeVisible();
    expect(router.state.location.search).toContain('succeeded=false');
  });

  it('offers every auth event type, and shows the attempted identifier when there is no user', async () => {
    const user = userEvent.setup();
    renderPage('?eventType=auth.login_failed');
    const failedLogins = all.filter((l) => l.eventType === 'auth.login_failed');
    await screen.findByText(`${failedLogins.length} total`);
    expect(screen.getAllByText('s****@example.org').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('combobox', { name: 'Event' }));
    expect(await screen.findAllByRole('option')).toHaveLength(AUTH_EVENT_TYPES.length + 1);
  });

  it('details toggles the details and the user agent', async () => {
    const user = userEvent.setup();
    renderPage('?eventType=auth.mfa_verified');
    await screen.findByText(/\d+ total/);
    await user.click(screen.getAllByRole('button', { name: 'Show details' })[0]!);
    expect(screen.getAllByText(/Mozilla\/5\.0/)[0]).toBeVisible();
    expect(screen.getAllByText(/totp/)[0]).toBeVisible();
  });
});
