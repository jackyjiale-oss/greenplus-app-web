import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { server } from '@/mocks/server';
import { mePermissions } from '@/test/permissions';
import { act, render, screen, within } from '@/test/render';

import { CompaniesPage } from './companies-page';

const renderPage = (search = '') =>
  render(<CompaniesPage />, {
    auth: 'superadmin',
    route: `/console/companies${search}`,
    path: '/console/companies',
    routes: [{ path: '/console/companies/:companyId', element: <p>Company page</p> }],
  });

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('companies page', () => {
  it('lists 10 of 25 companies by name and pages to the next 10', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Acme Sdn Bhd');
    expect(dataRows()).toHaveLength(10);
    expect(screen.getByText('25 total')).toBeInTheDocument();
    expect(dataRows()[0]).toHaveTextContent('ACME');
    expect(dataRows()[0]).toHaveTextContent('Acme Sdn Bhd');
    expect(dataRows()[1]).toHaveTextContent('Beta Trading');
    expect(screen.getByRole('link', { name: 'Acme Sdn Bhd' })).toHaveAttribute(
      'href',
      '/console/companies/company-a',
    );

    await user.click(screen.getByRole('button', { name: /Next/ }));
    await screen.findByText('Company 09');
    expect(dataRows()).toHaveLength(10);
    expect(screen.queryByText('Acme Sdn Bhd')).not.toBeInTheDocument();
  });

  it('searching acm leaves Acme and keeps ?search=acm', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('Beta Trading');
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'acm');
    await screen.findByText('1 total');
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0]).toHaveTextContent('Acme Sdn Bhd');
    expect(router.state.location.search).toContain('search=acm');
  });

  it('Back clears the box with ?search=, and typing the same search filters again', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('Beta Trading');
    const box = screen.getByRole('searchbox', { name: 'Search' });
    // A link to a search pushes a history entry; the box follows it, and Back undoes it.
    await act(() => router.navigate('/console/companies?search=acm'));
    await screen.findByText('1 total');
    expect(box).toHaveValue('acm');

    await act(() => router.navigate(-1));
    await screen.findByText('25 total');
    expect(box).toHaveValue('');
    expect(router.state.location.search).not.toContain('search=');

    await user.type(box, 'acm');
    await screen.findByText('1 total');
    expect(router.state.location.search).toContain('search=acm');
  });

  it('starts from ?search= in the URL', async () => {
    renderPage('?search=beta');
    await screen.findByText('1 total');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('beta');
  });

  it('the Disabled filter shows Company 07', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await screen.findByText('Acme Sdn Bhd');
    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(await screen.findByRole('option', { name: 'Disabled' }));
    await screen.findByText('1 total');
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0]).toHaveTextContent('Company 07');
    expect(within(dataRows()[0]!).getByText('Disabled')).toBeInTheDocument();
    expect(router.state.location.search).toContain('status=Disabled');
  });

  it('sorts newest first from the sort select', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Acme Sdn Bhd');
    await user.click(screen.getByRole('combobox', { name: 'Sort by' }));
    await user.click(await screen.findByRole('option', { name: 'Newest' }));
    await screen.findByText('Company 23');
    expect(dataRows()[0]).toHaveTextContent('Company 23');
  });

  it('with company.manage there is a Create company button', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Create company' })).toBeInTheDocument();
  });

  it('without company.manage there is no Create button', async () => {
    server.use(mePermissions(['cloudverify.company.view']));
    renderPage();
    await screen.findByText('Acme Sdn Bhd');
    expect(screen.queryByRole('button', { name: 'Create company' })).not.toBeInTheDocument();
  });
});
