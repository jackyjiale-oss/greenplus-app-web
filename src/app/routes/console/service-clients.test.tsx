import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { Component as ServiceClients } from './service-clients';

describe('console service clients route', () => {
  it("staff can't open service clients", async () => {
    render(<ServiceClients />, { auth: 'staff', route: '/console/service-clients' });
    expect(
      await screen.findByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add service client' })).not.toBeInTheDocument();
  });
});
