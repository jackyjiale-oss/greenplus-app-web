import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { CompanyPage } from './company-page';

const renderPage = () =>
  render(<CompanyPage companyId="company-a" />, {
    auth: 'superadmin',
    route: '/console/companies/company-a?tab=databases',
    path: '/console/companies/:companyId',
  });

const openAdd = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Add database' }));
  return screen.findByRole('dialog', { name: 'Add database' });
};

const fill = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  code: string,
  databaseName: string,
  label: string,
) => {
  await user.type(within(dialog).getByLabelText('Code'), code);
  await user.type(within(dialog).getByLabelText('Database name'), databaseName);
  await user.type(within(dialog).getByLabelText('Label'), label);
};

describe('company databases tab', () => {
  it('adding database HR2 lists it; a taken name keeps the dialog with the message', async () => {
    const user = userEvent.setup();
    renderPage();
    let dialog = await openAdd(user);
    await fill(user, dialog, 'HR2', 'ACME_HR', 'Second HR');
    await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "The database 'ACME_HR' is already listed for this company.",
    );
    expect(within(dialog).getByLabelText('Database name')).toHaveValue('ACME_HR');

    const name = within(dialog).getByLabelText('Database name');
    await user.clear(name);
    await user.type(name, 'ACME_HR2');
    await user.click(within(dialog).getByRole('button', { name: 'Add database' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('ACME_HR2')).toBeVisible();
    expect(within(table).getByText('HR2')).toBeVisible();

    dialog = await openAdd(user);
    expect(within(dialog).getByLabelText('Code')).toHaveValue('');
  });

  it('refuses a database name with ; = quotes or brackets before sending', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openAdd(user);
    await fill(user, dialog, 'X1', 'bad;name', 'Label');
    await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
    expect(await within(dialog).findByText("Can't contain ; = quotes or brackets")).toBeVisible();
  });

  it('edits a database: name, label and active', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = (await screen.findByText('ACME_HR')).closest('tr');
    if (!row) throw new Error('row missing');
    await user.click(within(row).getByRole('button', { name: 'Edit ACME_HR' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit database' });
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Label')).toHaveValue('Payroll and HR');
    });
    await user.click(within(dialog).getByRole('switch', { name: 'Active' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(
        within(screen.getByText('ACME_HR').closest('tr') as HTMLElement).getByText('Inactive'),
      ).toBeVisible();
    });
  });

  describe('idempotency key', () => {
    const DATABASES = apiUrl('/admin/cloud-verify/companies/company-a/databases');

    /** Answers the first POST with `first`, the next with 201, and records every Idempotency-Key. */
    const spy = (first: () => Response) => {
      const keys: (string | null)[] = [];
      server.use(
        http.post(DATABASES, ({ request }) => {
          keys.push(request.headers.get('idempotency-key'));
          return keys.length === 1 ? first() : HttpResponse.json({ id: 'db-new' }, { status: 201 });
        }),
      );
      return keys;
    };

    it('renews the key after a refusal and the user edits the request', async () => {
      const user = userEvent.setup();
      const keys = spy(() =>
        problem(409, 'cloudverify.database_name_taken', 'The database is already listed.'),
      );
      renderPage();
      const dialog = await openAdd(user);
      await fill(user, dialog, 'HR2', 'ACME_HR', 'Second HR');
      await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
      await within(dialog).findByRole('alert');
      const name = within(dialog).getByLabelText('Database name');
      await user.clear(name);
      await user.type(name, 'ACME_HR2');
      await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
      await waitFor(() => {
        expect(keys).toHaveLength(2);
      });
      expect(keys[0]).toBeTruthy();
      expect(keys[1]).toBeTruthy();
      expect(keys[1]).not.toBe(keys[0]);
    });

    it('keeps the key when a retry follows a failure with an unknown outcome', async () => {
      const user = userEvent.setup();
      const keys = spy(() => problem(500, 'server.error', 'Something went wrong.'));
      renderPage();
      const dialog = await openAdd(user);
      await fill(user, dialog, 'HR2', 'ACME_HR2', 'Second HR');
      await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
      await within(dialog).findByRole('alert');
      await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
      await waitFor(() => {
        expect(keys).toHaveLength(2);
      });
      expect(keys[0]).toBeTruthy();
      expect(keys[1]).toBe(keys[0]);
    });
  });

  it('keeps the dialog open on Escape while an add is in flight', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies/company-a/databases'), async () => {
        await delay(300);
        return HttpResponse.json({ id: 'db-new' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openAdd(user);
    await fill(user, dialog, 'HR2', 'ACME_HR2', 'Second HR');
    await user.click(within(dialog).getByRole('button', { name: 'Add database' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Add database' })).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
