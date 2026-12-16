import { describe, expect, it } from 'vitest';

import type {
  AuditLogResponse,
  CursorPageOfAuditLogResponse,
  CursorPageOfUserListItemResponse,
  RoleResponse,
  UserResponse,
} from '@/api/generated/model';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { ROLE_IDS } from '@/mocks/fixtures/roles';
import { MOCK_USER_IDS, type MockUserKey } from '@/mocks/fixtures/users';
import { signInMock } from '@/mocks/session';

const base = '/admin/auth';

function call(
  key: MockUserKey,
  path: string,
  method = 'GET',
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return fetch(apiUrl(`${base}${path}`), {
    method,
    headers: {
      authorization: `Bearer ${signInMock(key).accessToken}`,
      'content-type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const sa = (path: string, method = 'GET', body?: unknown, headers?: Record<string, string>) =>
  call('superadmin', path, method, body, headers);

async function problemOf(response: Response) {
  return (await response.json()) as { code?: string; errors?: Record<string, string[]> };
}

describe('auth administration mock handlers', () => {
  it('superadmin lists users newest first, with search by email prefix', async () => {
    const page = (await (
      await sa('/users?pageSize=100&includeTotalCount=true')
    ).json()) as CursorPageOfUserListItemResponse;
    expect(page.totalCount).toBe(mockDb.adminUsers.length);
    expect(mockDb.adminUsers).toHaveLength(30);
    const dates = page.items.map((u) => u.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(page.items.at(-1)?.email).toBe('superadmin@example.com');

    const found = (await (
      await sa('/users?search=USER2')
    ).json()) as CursorPageOfUserListItemResponse;
    expect(found.items.map((u) => u.email).sort()).toEqual([
      'user20@acme.test',
      'user21@acme.test',
      'user22@acme.test',
      'user23@acme.test',
      'user24@acme.test',
    ]);
    const suspended = found.items.find((u) => u.email === 'user20@acme.test');
    expect(suspended?.status).toBe('Suspended');
    expect(suspended?.isLockedOut).toBe(true);
  });

  it('staff creating a user with roleIds but without assign_roles is 403 role_assignment_not_allowed', async () => {
    const response = await call('staff', '/users', 'POST', {
      email: 'new@example.com',
      displayName: 'New',
      roleIds: [ROLE_IDS.user],
    });
    expect(response.status).toBe(403);
    expect((await problemOf(response)).code).toBe('auth.role_assignment_not_allowed');

    const plain = await call('staff', '/users', 'POST', {
      email: 'new@example.com',
      displayName: 'New',
    });
    expect(plain.status).toBe(201);
    const { id } = (await plain.json()) as { id: string };
    const user = mockDb.adminUsers.find((u) => u.id === id);
    expect(user?.roleIds).toEqual([ROLE_IDS.user]);
    const again = await call('staff', '/users', 'POST', {
      email: 'NEW@example.com',
      displayName: 'New',
    });
    expect((await problemOf(again)).code).toBe('auth.email_taken');
  });

  it('locking yourself is 400 cannot_lock_self', async () => {
    const response = await sa(`/users/${MOCK_USER_IDS.superadmin}/lock`, 'POST');
    expect(response.status).toBe(400);
    expect((await problemOf(response)).code).toBe('auth.cannot_lock_self');
  });

  it('staff locking superadmin is 403 cannot_manage_super_admin', async () => {
    const response = await call('staff', `/users/${MOCK_USER_IDS.superadmin}/lock`, 'POST');
    expect(response.status).toBe(403);
    expect((await problemOf(response)).code).toBe('auth.cannot_manage_super_admin');

    const ok = await call('staff', `/users/${MOCK_USER_IDS.user}/lock`, 'POST');
    expect(ok.status).toBe(204);
    expect(mockDb.adminUsers.find((u) => u.id === MOCK_USER_IDS.user)?.status).toBe('Suspended');
  });

  it("removing the only SuperAdmin's role is 409 last_super_admin", async () => {
    const response = await sa(`/users/${MOCK_USER_IDS.superadmin}/roles`, 'PUT', {
      roleIds: [ROLE_IDS.user],
    });
    expect(response.status).toBe(409);
    expect((await problemOf(response)).code).toBe('auth.last_super_admin');
  });

  it('a stale If-Match on the roles of a user is 412', async () => {
    const read = await sa(`/users/${MOCK_USER_IDS.user}`);
    const etag = read.headers.get('etag') ?? '';
    expect(etag).toBe(`"user-${MOCK_USER_IDS.user}-1"`);
    expect(((await read.json()) as UserResponse).roles.map((r) => r.name)).toEqual(['User']);

    const stale = await sa(
      `/users/${MOCK_USER_IDS.user}/roles`,
      'PUT',
      { roleIds: [] },
      {
        'If-Match': '"user-user-plain-9"',
      },
    );
    expect(stale.status).toBe(412);
    expect((await problemOf(stale)).code).toBe('concurrency.precondition_failed');

    const ok = await sa(
      `/users/${MOCK_USER_IDS.user}/roles`,
      'PUT',
      { roleIds: [ROLE_IDS.helpDesk] },
      { 'If-Match': etag },
    );
    expect(ok.status).toBe(204);
    expect(ok.headers.get('etag')).toBe(`"user-${MOCK_USER_IDS.user}-2"`);
  });

  it("renaming Admin is 409 system_role_protected; setting Admin's permissions is allowed", async () => {
    const rename = await sa(`/roles/${ROLE_IDS.admin}`, 'PUT', {
      name: 'Administrator',
      description: 'x',
    });
    expect(rename.status).toBe(409);
    expect((await problemOf(rename)).code).toBe('auth.system_role_protected');

    const set = await sa(`/roles/${ROLE_IDS.admin}/permissions`, 'PUT', {
      permissionIds: ['perm-auth.user.view'],
    });
    expect(set.status).toBe(204);
    const role = (await (await sa(`/roles/${ROLE_IDS.admin}`)).json()) as RoleResponse;
    expect(role.permissions.map((p) => p.code)).toEqual(['auth.user.view']);

    const superSet = await sa(`/roles/${ROLE_IDS.superAdmin}/permissions`, 'PUT', {
      permissionIds: [],
    });
    expect((await problemOf(superSet)).code).toBe('auth.system_role_protected');
  });

  it('granting the deprecated permission is 400 permission_not_found', async () => {
    const response = await sa(`/roles/${ROLE_IDS.helpDesk}/permissions`, 'PUT', {
      permissionIds: ['perm-auth.legacy.export'],
    });
    expect(response.status).toBe(400);
    expect((await problemOf(response)).code).toBe('auth.permission_not_found');

    const listed = (await (await sa('/permissions?pageSize=100')).json()) as {
      items: { code: string }[];
    };
    expect(listed.items.map((p) => p.code)).not.toContain('auth.legacy.export');
    const all = (await (await sa('/permissions?pageSize=100&includeDeprecated=true')).json()) as {
      items: { code: string }[];
    };
    expect(all.items.map((p) => p.code)).toContain('auth.legacy.export');
  });

  it('the sign-in log filters by eventType and refuses to before from', async () => {
    const failed = (await (
      await sa('/audit-logs?eventType=auth.login_failed&pageSize=100')
    ).json()) as CursorPageOfAuditLogResponse;
    const expected = mockDb.authAuditLogs.filter((l) => l.eventType === 'auth.login_failed');
    expect(failed.items).toHaveLength(expected.length);
    expect(failed.items.every((l: AuditLogResponse) => l.failureReason !== null)).toBe(true);

    const unknown = await sa('/audit-logs?eventType=nope');
    expect(unknown.status).toBe(400);
    expect((await problemOf(unknown)).errors).toHaveProperty('EventType');

    const reversed = await sa('/audit-logs?from=2026-12-10&to=2026-12-09');
    expect(reversed.status).toBe(400);
    expect((await problemOf(reversed)).errors).toHaveProperty('To');

    const bad = await sa('/audit-logs?succeeded=maybe');
    expect((await problemOf(bad)).code).toBe('request.malformed');
  });

  it('deleting Help desk removes it from every user who held it and changes their ETag', async () => {
    const holders = [MOCK_USER_IDS.user, MOCK_USER_IDS.companyadmin];
    for (const id of holders) {
      const user = mockDb.adminUsers.find((u) => u.id === id);
      user?.roleIds.push(ROLE_IDS.helpDesk);
    }
    const etags: (string | null)[] = [];
    for (const id of holders) {
      const response = await sa(`/users/${id}`);
      etags.push(response.headers.get('etag'));
      const user = (await response.json()) as UserResponse;
      expect(user.roles.map((r) => r.name)).toContain('Help desk');
    }

    expect((await sa(`/roles/${ROLE_IDS.helpDesk}`, 'DELETE')).status).toBe(204);

    for (const [index, id] of holders.entries()) {
      const response = await sa(`/users/${id}`);
      const user = (await response.json()) as UserResponse;
      expect(user.roles.map((r) => r.name)).toEqual(['User']);
      expect(response.headers.get('etag')).not.toBe(etags[index]);
    }
    const gone = await sa(`/roles/${ROLE_IDS.helpDesk}`);
    expect(gone.status).toBe(404);
    expect((await problemOf(gone)).code).toBe('auth.role_not_found');
  });

  it('locking the only active SuperAdmin is 409 last_super_admin', async () => {
    mockDb.adminUsers.push({
      ...(mockDb.adminUsers.find((u) => u.id === MOCK_USER_IDS.superadmin) as object),
      id: 'user-second-super',
      email: 'second@example.com',
    } as (typeof mockDb.adminUsers)[number]);
    const original = mockDb.adminUsers.find((u) => u.id === MOCK_USER_IDS.superadmin);
    if (original) original.status = 'Suspended';

    const response = await sa('/users/user-second-super/lock', 'POST');
    expect(response.status).toBe(409);
    expect((await problemOf(response)).code).toBe('auth.last_super_admin');
  });

  it('a role name that differs only by case is 409 role_name_taken', async () => {
    const response = await sa('/roles', 'POST', { name: 'HELP DESK', description: '' });
    expect(response.status).toBe(409);
    expect((await problemOf(response)).code).toBe('auth.role_name_taken');

    const ok = await sa('/roles', 'POST', { name: 'Auditor', description: '' });
    expect(ok.status).toBe(201);
    expect(ok.headers.get('location')).toMatch(/\/roles\/role-auditor$/);
  });

  it('a caller without the permission gets 403, an unknown user 404', async () => {
    const denied = await call('user', '/users');
    expect(denied.status).toBe(403);

    const missing = await sa('/users/nobody');
    expect(missing.status).toBe(404);
    expect((await problemOf(missing)).code).toBe('auth.user_not_found');
  });

  it('staff acting on a SuperAdmin is 403 cannot_manage_super_admin for unlock, reset, revoke and MFA', async () => {
    for (const action of ['unlock', 'force-password-reset', 'revoke-sessions', 'reset-mfa']) {
      const response = await call('staff', `/users/${MOCK_USER_IDS.superadmin}/${action}`, 'POST');
      expect(response.status, action).toBe(403);
      expect((await problemOf(response)).code, action).toBe('auth.cannot_manage_super_admin');
    }
  });
});
