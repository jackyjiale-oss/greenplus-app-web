import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { useAuth } from '@/core/auth';
import { notify } from '@/core/notify';
import { apiUrl } from '@/mocks/api-url';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { render, screen, waitFor } from '@/test/render';

import { ProfileForm } from './profile-form';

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
    let seenIfMatch: string | null = null;
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT') seenIfMatch = request.headers.get('if-match');
    });
    const user = userEvent.setup();
    renderForm();

    const name = await screen.findByLabelText('Display name');
    await user.clear(name);
    await user.type(name, 'Stella Staff');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByTestId('header-name')).toHaveTextContent('Stella Staff');
    });
    expect(seenIfMatch).toBe('"me-1"');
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
});
