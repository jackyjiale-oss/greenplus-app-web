import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen, waitFor, within } from '@/test/render';

import { routes } from './router';

describe('company devices sync', () => {
  it('approving from the member tab updates the queue', async () => {
    const user = userEvent.setup();
    const { router } = render(<div />, {
      auth: 'companyadmin',
      route: '/c/company-a/members/member-a-user01?tab=devices',
      routes,
    });
    await screen.findByText("User 01's Pixel 8");
    await user.click(screen.getByRole('button', { name: /^Approve .*Pixel 8/ }));
    await waitFor(() => {
      const row = screen.getByText("User 01's Pixel 8").closest('tr') as HTMLElement;
      expect(within(row).getByText('Approved')).toBeInTheDocument();
    });

    await router.navigate('/c/company-a/devices');
    expect(await screen.findByLabelText('Status')).toHaveTextContent('Pending');
    await screen.findByText("User 01's iPhone 15");
    await waitFor(() => {
      expect(screen.getAllByRole('row').slice(1)).toHaveLength(3);
    });
    expect(screen.queryByText("User 01's Pixel 8")).not.toBeInTheDocument();
  });
});
