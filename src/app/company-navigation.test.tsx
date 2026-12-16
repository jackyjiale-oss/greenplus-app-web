import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { routes } from './router';

describe('company navigation', () => {
  it('the sidebar has an Apps link for the company', async () => {
    render(<div />, { auth: 'companyadmin', route: '/c/company-a/apps', routes });
    const link = await screen.findByRole('link', { name: 'Apps' });
    expect(link).toHaveAttribute('href', '/c/company-a/apps');
  });
});
