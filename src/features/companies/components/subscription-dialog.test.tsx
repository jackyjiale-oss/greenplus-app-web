import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { CompanyPage } from './company-page';

const renderPage = (companyId = 'company-a') =>
  render(<CompanyPage companyId={companyId} />, {
    auth: 'superadmin',
    route: `/console/companies/${companyId}?tab=apps`,
    path: '/console/companies/:companyId',
  });

const rowOf = async (name: string) => {
  const row = (await screen.findByText(name)).closest('tr');
  if (!row) throw new Error(`row for ${name} missing`);
  return row;
};

const openSubscribe = async (user: ReturnType<typeof userEvent.setup>, companyId = 'company-b') => {
  renderPage(companyId);
  await rowOf('Warehouse');
  await user.click(screen.getByRole('button', { name: 'Subscribe' }));
  return screen.findByRole('dialog', { name: 'Subscribe to an app' });
};

const openEdit = async (user: ReturnType<typeof userEvent.setup>) => {
  renderPage();
  const row = await rowOf('Warehouse');
  await user.click(within(row).getByRole('button', { name: 'Edit Warehouse' }));
  const dialog = await screen.findByRole('dialog', { name: 'Edit subscription' });
  await within(dialog).findByRole('checkbox', { name: 'Receiving' });
  return dialog;
};

const pickDay = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  field: string,
  day: string,
) => {
  const label = within(dialog).getByText(field);
  const group = label.closest('div');
  if (!group) throw new Error('field missing');
  await user.click(within(group).getAllByRole('button')[0]!);
  await user.click(within(await screen.findByRole('grid')).getByText(day));
};

describe('subscription dialog', () => {
  it('the app select leaves out Sales Order and the apps already subscribed', async () => {
    const user = userEvent.setup();
    const dialog = await openSubscribe(user);
    await user.click(within(dialog).getByRole('combobox', { name: 'App' }));
    const options = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(options).toEqual(['HR Mobile']);
  });

  it('the app select leaves out an app with no active module', async () => {
    const hr = mockDb.catalogueApps.find((app) => app.id === 'app-hr');
    if (!hr) throw new Error('fixture missing');
    hr.modules = hr.modules.map((module) => ({ ...module, isActive: false }));
    const user = userEvent.setup();
    const dialog = await openSubscribe(user);
    await user.click(within(dialog).getByRole('combobox', { name: 'App' }));
    expect(screen.queryByRole('option', { name: 'HR Mobile' })).not.toBeInTheDocument();
  });

  it('an expiry before the start is refused before sending', async () => {
    const user = userEvent.setup();
    let sent = false;
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies/company-b/apps'), () => {
        sent = true;
        return HttpResponse.json({ id: 'capp-x' }, { status: 201 });
      }),
    );
    const dialog = await openSubscribe(user);
    await user.click(within(dialog).getByRole('combobox', { name: 'App' }));
    await user.click(await screen.findByRole('option', { name: 'HR Mobile' }));
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Leave' }));
    await pickDay(user, dialog, 'Start date', '20');
    await pickDay(user, dialog, 'Expiry', '10');
    await user.click(within(dialog).getByRole('button', { name: 'Subscribe' }));
    expect(
      await within(dialog).findByText('The expiry can’t be before the start date'),
    ).toBeVisible();
    expect(sent).toBe(false);
  });

  it('asks for a module and a start date', async () => {
    const user = userEvent.setup();
    const dialog = await openSubscribe(user);
    await user.click(within(dialog).getByRole('combobox', { name: 'App' }));
    await user.click(await screen.findByRole('option', { name: 'HR Mobile' }));
    await user.click(within(dialog).getByRole('button', { name: 'Subscribe' }));
    expect(await within(dialog).findByText('Choose at least one module')).toBeVisible();
    expect(within(dialog).getAllByText('This field is required').length).toBeGreaterThan(0);
  });

  it('removing Picking in an edit warns and saves', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.put(
        apiUrl('/admin/cloud-verify/companies/company-a/apps/capp-a-wh'),
        async ({ request }) => {
          body = await request.clone().json();
          return undefined;
        },
      ),
    );
    const dialog = await openEdit(user);
    expect(
      within(dialog).getByText(
        'Removing a module also removes it from every member who was granted it.',
      ),
    ).toBeVisible();
    expect(within(dialog).getByText('A lower seat limit keeps the existing grants.')).toBeVisible();
    // Stocktake is bought but switched off in the catalogue: it stays offered and checked, marked Inactive.
    expect(within(dialog).getByRole('checkbox', { name: 'Stocktake (Inactive)' })).toBeChecked();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Picking' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(body).toMatchObject({
      moduleIds: ['mod-wh-receiving', 'mod-wh-stocktake'],
      maxUsers: 3,
    });
    const row = await rowOf('Warehouse');
    expect(within(row).queryByText(/Picking/)).not.toBeInTheDocument();
    expect(within(row).getByText('Receiving, Stocktake (Inactive)')).toBeVisible();
  });

  it("saving a subscription refreshes the company portal's views of the company, members included", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderPage();
    const row = await rowOf('Warehouse');
    // A cached members list of the company portal, which the grants in it depend on.
    queryClient.setQueryData(['company', 'company-a', 'members', 'list'], { items: [] });
    await user.click(within(row).getByRole('button', { name: 'Edit Warehouse' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit subscription' });
    await within(dialog).findByRole('checkbox', { name: 'Receiving' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Picking' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      queryClient.getQueryState(['company', 'company-a', 'members', 'list'])?.isInvalidated,
    ).toBe(true);
  });

  it('an edit that changes only the expiry sends the same modules, Stocktake included', async () => {
    const user = userEvent.setup();
    let body: { moduleIds?: string[] } = {};
    server.use(
      http.put(
        apiUrl('/admin/cloud-verify/companies/company-a/apps/capp-a-wh'),
        async ({ request }) => {
          body = (await request.clone().json()) as { moduleIds?: string[] };
          return undefined;
        },
      ),
    );
    const dialog = await openEdit(user);
    await pickDay(user, dialog, 'Expiry', '15');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(body.moduleIds?.toSorted()).toEqual([
      'mod-wh-picking',
      'mod-wh-receiving',
      'mod-wh-stocktake',
    ]);
  });

  it('an app missing from the catalogue still edits, offering the modules it bought', async () => {
    const user = userEvent.setup();
    server.use(http.get(apiUrl('/admin/cloud-verify/apps'), () => HttpResponse.json([])));
    const dialog = await openEdit(user);
    expect(within(dialog).getByRole('checkbox', { name: 'Picking' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('a 412 keeps the dialog, and Reload shows the new values', async () => {
    const user = userEvent.setup();
    server.use(
      http.put(apiUrl('/admin/cloud-verify/companies/company-a/apps/capp-a-wh'), () =>
        HttpResponse.json(
          { title: 'Precondition failed', status: 412, code: 'precondition_failed' },
          { status: 412, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const dialog = await openEdit(user);
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(
      await within(dialog).findByText(
        'This record changed since you opened it. Reload to see the latest version.',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(within(dialog).queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument();
    });
  });

  it('a company with no active database says so and disables Save', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl('/admin/cloud-verify/companies/company-b'), () => {
        return HttpResponse.json({
          id: 'company-b',
          code: 'BETA',
          name: 'Beta Trading',
          registrationNumber: null,
          email: null,
          phoneNumber: null,
          address: null,
          status: 'Active',
          statusChangedAt: null,
          statusChangedBy: null,
          statusReason: null,
          createdAt: '2026-01-01T00:00:00Z',
          server: null,
          databases: [
            {
              id: 'db-beta-main',
              code: 'MAIN',
              databaseName: 'BETA_MAIN',
              label: 'Main',
              isActive: false,
            },
          ],
        });
      }),
    );
    const dialog = await openSubscribe(user);
    expect(within(dialog).getByText('Add an active database first')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Subscribe' })).toBeDisabled();
  });
});
