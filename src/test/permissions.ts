import { http, HttpResponse } from 'msw';

import type { Permission } from '@/config/permissions';
import { apiUrl } from '@/mocks/api-url';
import { MOCK_USERS } from '@/mocks/fixtures/users';
import { meResponse } from '@/mocks/handlers/auth';
import { requireSession } from '@/mocks/session';

/**
 * A handler for `GET /auth/me` that answers as the signed-in demo user, with `permissions` in place of the
 * ones the fixtures give them. Use it with `server.use(mePermissions([...]))` before rendering with
 * `auth: 'superadmin'` to test a screen as a user who holds fewer permissions.
 *
 * It changes what the UI shows only: the mock's write handlers still use the fixture's permissions.
 */
export function mePermissions(permissions: Permission[]) {
  return http.get(apiUrl('/auth/me'), ({ request }) => {
    const session = requireSession(request);
    if (session instanceof Response) return session;
    const user = MOCK_USERS.find((candidate) => candidate.id === session.userId);
    if (!user) return new HttpResponse(null, { status: 401 });
    return HttpResponse.json({ ...meResponse(user), permissions });
  });
}
