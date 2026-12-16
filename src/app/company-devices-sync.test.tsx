import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen, waitFor, within } from '@/test/render';

import { routes } from './router';

const dataRows = () => screen.getAllByRole('row').slice(1);

describe('company devices sync', () => {
  it('approving from the member tab updates an already-loaded queue', async () => {
    const user = userEvent.setup();
    const { router } = render(<div />, {
      auth: 'companyadmin',
      route: '/c/company-a/devices',
      routes,
    });
    expect(await screen.findByLabelText('Status')).toHaveTextContent('Pending');
    await screen.findByText("User 01's Pixel 8");
    expect(dataRows()).toHaveLength(4);

    await router.navigate('/c/company-a/members/member-a-user01?tab=devices');
    await screen.findByRole('heading', { level: 1, name: 'User 01' });
    await user.click(await screen.findByRole('button', { name: /^Approve .*Pixel 8/ }));
    await waitFor(() => {
      const row = screen.getByText("User 01's Pixel 8").closest('tr') as HTMLElement;
      expect(within(row).getByText('Approved')).toBeInTheDocument();
    });

    await router.navigate('/c/company-a/devices');
    expect(await screen.findByLabelText('Status')).toHaveTextContent('Pending');
    await waitFor(() => {
      expect(screen.queryByText("User 01's Pixel 8")).not.toBeInTheDocument();
      expect(dataRows()).toHaveLength(3);
    });
  });

  it('approving from the member tab updates the overview count', async () => {
    const user = userEvent.setup();
    const { router } = render(<div />, { auth: 'companyadmin', route: '/c/company-a', routes });
    expect(await screen.findByRole('link', { name: /Pending devices.*4/ })).toBeVisible();

    await router.navigate('/c/company-a/members/member-a-user01?tab=devices');
    await screen.findByRole('heading', { level: 1, name: 'User 01' });
    await user.click(await screen.findByRole('button', { name: /^Approve .*Pixel 8/ }));
    await waitFor(() => {
      const row = screen.getByText("User 01's Pixel 8").closest('tr') as HTMLElement;
      expect(within(row).getByText('Approved')).toBeInTheDocument();
    });

    await router.navigate('/c/company-a');
    expect(await screen.findByRole('link', { name: /Pending devices.*3/ })).toBeVisible();
  });
});
