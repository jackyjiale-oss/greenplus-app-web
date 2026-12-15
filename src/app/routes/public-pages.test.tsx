import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import { paths } from '@/config/paths';
import { render, screen } from '@/test/render';

const publicRoutes: RouteObject[] = [
  {
    lazy: () => import('./public/layout'),
    children: [
      { path: paths.public.forgotPassword.pattern, lazy: () => import('./public/forgot-password') },
      { path: paths.public.resetPassword.pattern, lazy: () => import('./public/reset-password') },
      { path: paths.public.confirmEmail.pattern, lazy: () => import('./public/confirm-email') },
    ],
  },
];

function renderAt(url: string, auth: 'anonymous' | 'staff') {
  return render(<></>, { auth, path: '/__ui', route: url, routes: publicRoutes });
}

describe('public email-link routes', () => {
  it.each([
    ['/forgot-password', 'Forgot your password?'],
    ['/reset-password?token=ok', 'Set your password'],
    ['/confirm-email?token=ok', 'Confirm your email'],
  ])('%s opens for a signed-out visitor', async (url, heading) => {
    renderAt(url, 'anonymous');
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });

  it('opens for a signed-in visitor too', async () => {
    renderAt('/forgot-password', 'staff');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Forgot your password?' }),
    ).toBeInTheDocument();
  });
});
