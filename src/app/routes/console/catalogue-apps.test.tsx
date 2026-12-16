import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { Component as CatalogueApps } from './catalogue-apps';

describe('console catalogue route', () => {
  it("staff can't open the catalogue", async () => {
    render(<CatalogueApps />, { auth: 'staff', route: '/console/catalogue/apps' });
    expect(
      await screen.findByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add app' })).not.toBeInTheDocument();
  });
});
