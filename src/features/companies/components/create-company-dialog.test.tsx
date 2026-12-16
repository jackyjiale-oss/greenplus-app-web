import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '@/mocks/api-url';
import { server } from '@/mocks/server';
import { render, screen, waitFor, within } from '@/test/render';

import { CompaniesPage } from './companies-page';

const renderPage = () =>
  render(<CompaniesPage />, {
    auth: 'superadmin',
    route: '/console/companies',
    path: '/console/companies',
    routes: [{ path: '/console/companies/:companyId', element: <p>Company page</p> }],
  });

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByText('Acme Sdn Bhd');
  await user.click(screen.getByRole('button', { name: 'Create company' }));
  return screen.findByRole('dialog', { name: 'Create company' });
};

const fill = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  code: string,
  name: string,
) => {
  await user.type(within(dialog).getByLabelText('Code'), code);
  await user.type(within(dialog).getByLabelText('Name'), name);
};

describe('create company dialog', () => {
  it('says how the code is saved', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    expect(
      within(dialog).getByText('Letters and digits; saved in capitals and never changed.'),
    ).toBeInTheDocument();
  });

  it('asks for a code and a name before sending anything', async () => {
    const user = userEvent.setup();
    let posted = false;
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies'), () => {
        posted = true;
        return HttpResponse.json({ id: 'x' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Email'), 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    expect((await within(dialog).findAllByText('This field is required')).length).toBeGreaterThan(
      0,
    );
    expect(posted).toBe(false);
  });

  it('creating a company lands on its page', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies'), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 'company-new' }, { status: 201 });
      }),
    );
    const { router } = renderPage();
    const dialog = await openDialog(user);
    await fill(user, dialog, '  newco  ', 'New Co');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await screen.findByText('Company page');
    expect(router.state.location.pathname).toBe('/console/companies/company-new');
    expect(body).toMatchObject({ code: 'newco', name: 'New Co', email: null });
  });

  it('a taken code shows the message and keeps the values', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await fill(user, dialog, 'acme', 'Another Acme');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "The company code 'ACME' is already in use.",
    );
    expect(within(dialog).getByLabelText('Code')).toHaveValue('acme');
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Another Acme');
    expect(screen.queryByText('Company page')).not.toBeInTheDocument();
  });

  it('a retried create sends the same Idempotency-Key', async () => {
    const user = userEvent.setup();
    const keys: (string | null)[] = [];
    let calls = 0;
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies'), ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { title: 'Server error', status: 500, detail: 'Something went wrong.' },
              { status: 500 },
            )
          : HttpResponse.json({ id: 'company-new' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openDialog(user);
    await fill(user, dialog, 'retry', 'Retry Co');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await within(dialog).findByRole('alert');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await screen.findByText('Company page');
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it('after a refusal, the edited request goes with a new Idempotency-Key and succeeds', async () => {
    const user = userEvent.setup();
    const keys: (string | null)[] = [];
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies'), async ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        const { code } = (await request.json()) as { code: string };
        return code === 'acme'
          ? HttpResponse.json(
              {
                title: 'Conflict',
                status: 409,
                detail: "The company code 'ACME' is already in use.",
                code: 'cloudverify.company_code_taken',
              },
              { status: 409 },
            )
          : HttpResponse.json({ id: 'company-new' }, { status: 201 });
      }),
    );
    renderPage();
    const dialog = await openDialog(user);
    await fill(user, dialog, 'acme', 'Another');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await within(dialog).findByRole('alert');
    await user.clear(within(dialog).getByLabelText('Code'));
    await user.type(within(dialog).getByLabelText('Code'), 'fresh');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await screen.findByText('Company page');
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
  });

  it('opens empty with a new key after it was closed', async () => {
    const user = userEvent.setup();
    const keys: (string | null)[] = [];
    server.use(
      http.post(apiUrl('/admin/cloud-verify/companies'), ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        return HttpResponse.json(
          {
            title: 'Conflict',
            status: 409,
            detail: 'Taken.',
            code: 'cloudverify.company_code_taken',
          },
          { status: 409 },
        );
      }),
    );
    renderPage();
    let dialog = await openDialog(user);
    await fill(user, dialog, 'one', 'One');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await within(dialog).findByRole('alert');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    dialog = await openDialog(user);
    expect(within(dialog).getByLabelText('Code')).toHaveValue('');
    await fill(user, dialog, 'two', 'Two');
    await user.click(within(dialog).getByRole('button', { name: 'Create company' }));
    await waitFor(() => {
      expect(keys).toHaveLength(2);
    });
    expect(keys[1]).not.toBe(keys[0]);
  });
});
