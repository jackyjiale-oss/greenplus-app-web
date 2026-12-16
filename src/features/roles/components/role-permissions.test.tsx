import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { notify } from '@/core/notify';
import { apiUrl } from '@/mocks/api-url';
import { mockDb } from '@/mocks/db';
import { LEGACY_PERMISSION_CODE, permissionId, ROLE_IDS } from '@/mocks/fixtures/roles';
import { problem } from '@/mocks/problem';
import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { render, screen, waitFor, within } from '@/test/render';

import { RolePage } from './role-page';
import { groupPermissions } from '../api/permissions';

const renderPage = (roleId: string = ROLE_IDS.helpDesk) =>
  render(<RolePage roleId={roleId} />, {
    auth: 'superadmin',
    route: `/console/roles/${roleId}`,
    path: '/console/roles/:roleId',
  });

const helpDesk = () => {
  const found = mockDb.roles.find((r) => r.id === ROLE_IDS.helpDesk);
  if (!found) throw new Error('fixture missing');
  return found;
};

const trails = () => screen.findByRole('checkbox', { name: /audit\.trails\.view/ });

describe('role permissions', () => {
  it('permissions are grouped under auth, cloudverify (Companies), files, notifications and audit', async () => {
    renderPage();
    await trails();
    const legends = screen
      .getAllByRole('group')
      .map((group) => group.querySelector('legend')?.textContent);
    expect(legends).toEqual([
      'Audit trail',
      'Accounts and access',
      'Companies',
      'Files',
      'Notifications',
    ]);
    const auth = screen.getByRole('group', { name: 'Accounts and access' });
    expect(within(auth).getByRole('checkbox', { name: /auth\.user\.view/ })).toBeChecked();
    expect(within(auth).getByRole('checkbox', { name: /auth\.user\.lock/ })).not.toBeChecked();
    expect(within(auth).queryByRole('checkbox', { name: /auth\.legacy\.export/ })).toBeNull();
    // A checkbox shows its description as a hint.
    expect(within(auth).getAllByText(/Allows the holder to/).length).toBeGreaterThan(0);
  });

  it("SuperAdmin's permissions are read-only with the explanation", async () => {
    renderPage(ROLE_IDS.superAdmin);
    expect(await screen.findByText('SuperAdmin always holds every permission.')).toBeVisible();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save permissions' })).not.toBeInTheDocument();
  });

  it('granting audit.trails.view to Help desk saves with If-Match and shows it checked', async () => {
    const user = userEvent.setup();
    const ifMatch: (string | null)[] = [];
    const record = ({ request }: { request: Request }) => {
      if (request.method === 'PUT' && request.url.endsWith('/permissions')) {
        ifMatch.push(request.headers.get('if-match'));
      }
    };
    server.events.on('request:start', record);
    onTestFinished(() => {
      server.events.removeListener('request:start', record);
    });
    const saved = vi.spyOn(notify, 'success');
    renderPage();
    expect(await trails()).not.toBeChecked();
    await user.click(await trails());
    await user.click(screen.getByRole('button', { name: 'Save permissions' }));

    await waitFor(() => {
      expect(helpDesk().permissionIds).toContain(permissionId('audit.trails.view'));
    });
    expect(ifMatch).toEqual(['"role-role-helpdesk-1"']);
    expect(await trails()).toBeChecked();
    expect(saved).toHaveBeenCalledWith('Permissions saved');

    // A second save uses the new ETag, so it is not refused as stale.
    await user.click(await screen.findByRole('checkbox', { name: /auth\.user\.lock/ }));
    await user.click(screen.getByRole('button', { name: 'Save permissions' }));
    await waitFor(() => {
      expect(helpDesk().permissionIds).toContain(permissionId('auth.user.lock'));
    });
    expect(ifMatch).toEqual(['"role-role-helpdesk-1"', '"role-role-helpdesk-2"']);
  });

  it('saving permissions reads the signed-in user again, who may hold the role', async () => {
    const user = userEvent.setup();
    let reads = 0;
    const record = ({ request }: { request: Request }) => {
      if (request.method === 'GET' && new URL(request.url).pathname.endsWith('/auth/me'))
        reads += 1;
    };
    renderPage();
    await user.click(await trails());
    server.events.on('request:start', record);
    onTestFinished(() => {
      server.events.removeListener('request:start', record);
    });
    await user.click(screen.getByRole('button', { name: 'Save permissions' }));
    await waitFor(() => {
      expect(reads).toBe(1);
    });
  });

  it('a 412 keeps the choices and Reload shows the current permissions', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await trails());

    helpDesk().permissionIds = [...helpDesk().permissionIds, permissionId('auth.user.lock')];
    helpDesk().version += 1;

    await user.click(screen.getByRole('button', { name: 'Save permissions' }));
    expect(await screen.findByText(/changed since you opened it/)).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /audit\.trails\.view/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: /auth\.user\.lock/ })).toBeChecked();
    });
    expect(screen.getByRole('checkbox', { name: /audit\.trails\.view/ })).not.toBeChecked();
    expect(screen.queryByText(/changed since you opened it/)).not.toBeInTheDocument();
  });

  it('a refused grant shows the message and keeps the choices', async () => {
    const user = userEvent.setup();
    server.use(
      http.put(apiUrl('/admin/auth/roles/:id/permissions'), () =>
        problem(
          403,
          'auth.permission_grant_not_allowed',
          'You cannot grant a permission you do not hold yourself.',
        ),
      ),
    );
    renderPage();
    await user.click(await trails());
    await user.click(screen.getByRole('button', { name: 'Save permissions' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You cannot grant a permission you do not hold yourself.',
    );
    expect(screen.getByRole('checkbox', { name: /audit\.trails\.view/ })).toBeChecked();
  });

  it('a held deprecated permission shows with a badge and disappears once unchecked', async () => {
    const user = userEvent.setup();
    helpDesk().permissionIds = [...helpDesk().permissionIds, permissionId(LEGACY_PERMISSION_CODE)];
    renderPage();
    const legacy = await screen.findByRole('checkbox', { name: /auth\.legacy\.export/ });
    expect(legacy).toBeChecked();
    const auth = screen.getByRole('group', { name: 'Accounts and access' });
    expect(within(auth).getByText('Deprecated')).toBeInTheDocument();

    await user.click(legacy);
    expect(
      screen.queryByRole('checkbox', { name: /auth\.legacy\.export/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save permissions' }));
    await waitFor(() => {
      expect(helpDesk().permissionIds).not.toContain(permissionId(LEGACY_PERMISSION_CODE));
    });
    expect(
      screen.queryByRole('checkbox', { name: /auth\.legacy\.export/ }),
    ).not.toBeInTheDocument();
  });

  it('a role page without permission.view lists the codes read-only', async () => {
    server.use(mePermissions(['auth.role.view', 'auth.role.manage']));
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Help desk' });
    const permissions = await screen.findByRole('region', { name: 'Permissions' });
    const list = await within(permissions).findByRole('list');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['auth.user.reset_password', 'auth.user.view']);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save permissions' })).not.toBeInTheDocument();
  });

  it('a permissions list that fails shows the message with Try again', async () => {
    server.use(
      http.get(apiUrl('/admin/auth/permissions'), () =>
        HttpResponse.json({ status: 500, code: 'server_error', detail: 'Down' }, { status: 500 }),
      ),
    );
    renderPage();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
  });
});

describe('groupPermissions', () => {
  const p = (code: string, module: string) => ({
    id: code,
    code,
    module,
    name: code,
    description: '',
    isDeprecated: false,
  });
  it('sorts the modules and the codes within each', () => {
    const groups = groupPermissions([p('b.z', 'b'), p('a.y', 'a'), p('b.a', 'b')]);
    expect(groups.map((g) => g.module)).toEqual(['a', 'b']);
    expect(groups[1]?.permissions.map((x) => x.code)).toEqual(['b.a', 'b.z']);
  });
});
