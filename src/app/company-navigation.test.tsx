import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { routes } from './router';

describe('company navigation', () => {
  it('the sidebar has an Apps link for the company', async () => {
    render(<div />, { auth: 'companyadmin', route: '/c/company-a/apps', routes });
    const link = await screen.findByRole('link', { name: 'Apps' });
    expect(link).toHaveAttribute('href', '/c/company-a/apps');
  });

  it('the sidebar has a Devices link, before Apps', async () => {
    render(<div />, { auth: 'companyadmin', route: '/c/company-a/apps', routes });
    const link = await screen.findByRole('link', { name: 'Devices' });
    expect(link).toHaveAttribute('href', '/c/company-a/devices');
    const apps = screen.getByRole('link', { name: 'Apps' });
    expect(link.compareDocumentPosition(apps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
