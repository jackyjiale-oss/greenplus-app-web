import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test/render';

import { EntityTabs } from './entity-tabs';

const tabs = [
  { id: 'overview', label: 'Overview', content: <p>Overview body</p> },
  { id: 'members', label: 'Members', content: <p>Members body</p> },
];

describe('EntityTabs', () => {
  it('syncs ?tab=', async () => {
    const user = userEvent.setup();
    const { router } = render(<EntityTabs tabs={tabs} />, { route: '/x?other=1' });
    expect(screen.getByText('Overview body')).toBeInTheDocument();
    expect(screen.queryByText('Members body')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Members' }));
    expect(screen.getByText('Members body')).toBeInTheDocument();
    expect(screen.queryByText('Overview body')).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('?other=1&tab=members');
  });

  it('reads the tab from the URL', () => {
    render(<EntityTabs tabs={tabs} />, { route: '/x?tab=members' });
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
  });

  it('falls back to defaultTab, then to the first tab, for an unknown value', () => {
    const first = render(<EntityTabs tabs={tabs} defaultTab="members" />, { route: '/x?tab=nope' });
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
    first.unmount();
    render(<EntityTabs tabs={tabs} />, { route: '/x?tab=nope' });
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });

  it('replaces history on a tab switch', async () => {
    const user = userEvent.setup();
    const { router } = render(<EntityTabs tabs={tabs} />, { route: '/x' });
    const before = router.state.historyAction;
    await user.click(screen.getByRole('tab', { name: 'Members' }));
    expect(before).toBe('POP');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('drops ?cursor= on a tab switch only when resetCursor is set', async () => {
    const user = userEvent.setup();
    const kept = render(<EntityTabs tabs={tabs} />, { route: '/x?cursor=abc' });
    await user.click(screen.getByRole('tab', { name: 'Members' }));
    expect(kept.router.state.location.search).toBe('?cursor=abc&tab=members');
    kept.unmount();

    const reset = render(<EntityTabs tabs={tabs} resetCursor />, {
      route: '/x?cursor=abc&pageSize=10',
    });
    await user.click(screen.getByRole('tab', { name: 'Members' }));
    expect(reset.router.state.location.search).toBe('?pageSize=10&tab=members');
  });
});
