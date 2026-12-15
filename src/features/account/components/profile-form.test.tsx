import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAuth } from '@/core/auth';
import * as i18nModule from '@/core/i18n';
import { notify } from '@/core/notify';
import { apiUrl } from '@/mocks/api-url';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { render, screen, waitFor } from '@/test/render';

import { ProfileForm } from './profile-form';

vi.mock('@/core/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/auth')>();
  return { ...actual, useAuth: vi.fn(actual.useAuth) };
});

const putEtags: (string | null)[] = [];
const recordPut = ({ request }: { request: Request }) => {
  if (request.method === 'PUT') putEtags.push(request.headers.get('if-match'));
};
afterEach(() => {
  server.events.removeListener('request:start', recordPut);
  putEtags.length = 0;
});

const meBody = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-staff',
  email: 'staff@example.com',
  emailConfirmed: true,
  displayName: 'Changed elsewhere',
  locale: 'en',
  timeZone: 'Asia/Kuala_Lumpur',
  roles: [],
  permissions: [],
  phoneNumber: null,
  phoneNumberVerifiedAt: null,
  ...overrides,
});

function HeaderName() {
  const { user } = useAuth();
  return <p data-testid="header-name">{user?.name}</p>;
}

function renderForm() {
  return render(
    <>
      <HeaderName />
      <ProfileForm />
    </>,
    { auth: 'staff', route: '/console/account', path: '/console/account' },
  );
}

describe('profile form', () => {
  it('profile saves with If-Match and updates the header name', async () => {
    const success = vi.spyOn(notify, 'success');
    server.events.on('request:start', recordPut);
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.clear(name);
    await user.type(name, 'Stella Staff');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByTestId('header-name')).toHaveTextContent('Stella Staff');
    });
    expect(putEtags).toEqual(['"me-1"']);
    await waitFor(() => {
      expect(success).toHaveBeenCalledWith('Profile saved.');
    });
  });

  it('profile 412 shows the stale message and reload refetches', async () => {
    server.use(
      http.put(apiUrl('/auth/me'), () => problem(412, 'http.412', 'The profile changed.')),
    );
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.clear(name);
    await user.type(name, 'Mine');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/changed since you opened it/i)).toBeInTheDocument();

    server.use(
      http.get(apiUrl('/auth/me'), () =>
        HttpResponse.json(
          {
            id: 'user-staff',
            email: 'staff@example.com',
            emailConfirmed: true,
            displayName: 'Changed elsewhere',
            locale: 'en',
            timeZone: 'Asia/Kuala_Lumpur',
            roles: [],
            permissions: [],
            phoneNumber: null,
            phoneNumberVerifiedAt: null,
          },
          { headers: { ETag: '"me-5"' } },
        ),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Reload' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Display name')).toHaveValue('Changed elsewhere');
    });
    expect(screen.queryByText(/changed since you opened it/i)).not.toBeInTheDocument();
  });

  it('keeps the save result when refreshing the session fails afterwards', async () => {
    const success = vi.spyOn(notify, 'success');
    const actual = await vi.importActual<typeof import('@/core/auth')>('@/core/auth');
    vi.mocked(useAuth).mockImplementation(() => ({
      ...actual.useAuth(),
      refreshUser: () => Promise.reject(new Error('boom')),
    }));
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.clear(name);
    await user.type(name, 'Stella Staff');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(success).toHaveBeenCalledWith('Profile saved.');
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    vi.mocked(useAuth).mockImplementation(actual.useAuth);
  });

  it('a failed reload keeps the stale banner and the typed values', async () => {
    server.use(
      http.put(apiUrl('/auth/me'), () => problem(412, 'http.412', 'The profile changed.')),
    );
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.clear(name);
    await user.type(name, 'Mine');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/changed since you opened it/i)).toBeInTheDocument();

    server.use(http.get(apiUrl('/auth/me'), () => new HttpResponse(null, { status: 500 })));
    await user.click(screen.getByRole('button', { name: 'Reload' }));

    await waitFor(() => {
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(1);
    });
    expect(screen.getByText(/changed since you opened it/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Display name')).toHaveValue('Mine');
  });

  it('after Reload the next save sends the new ETag', async () => {
    server.events.on('request:start', recordPut);
    server.use(
      http.put(apiUrl('/auth/me'), ({ request }) =>
        request.headers.get('if-match') === '"me-5"'
          ? HttpResponse.json(meBody({ displayName: 'Saved' }), { headers: { ETag: '"me-6"' } })
          : problem(412, 'http.412', 'The profile changed.'),
      ),
    );
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.type(name, 'x');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/changed since you opened it/i)).toBeInTheDocument();

    server.use(
      http.get(apiUrl('/auth/me'), () =>
        HttpResponse.json(meBody(), { headers: { ETag: '"me-5"' } }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Display name')).toHaveValue('Changed elsewhere');
    });
    await user.type(screen.getByLabelText('Display name'), '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(putEtags).toEqual(['"me-1"', '"me-5"']);
    });
  });

  it('changes the language when the saved locale differs from the active one', async () => {
    const change = vi.spyOn(i18nModule, 'changeLocale').mockResolvedValue();
    server.use(
      http.put(apiUrl('/auth/me'), () =>
        HttpResponse.json(meBody({ displayName: 'Stella', locale: 'ms' }), {
          headers: { ETag: '"me-2"' },
        }),
      ),
    );
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.type(name, 'x');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(change).toHaveBeenCalledWith('ms');
    });
  });
});
