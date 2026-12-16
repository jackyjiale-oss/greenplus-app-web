import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatCard } from './stat-card';

const meta = {
  title: 'UI/StatCard',
  component: StatCard,
  args: { label: 'Companies', value: 1234 },
  decorators: [
    (Story) => (
      <div className="w-64">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StatCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Linked: Story = { args: { to: '/companies' } };

export const TextValue: Story = { args: { label: 'Plan', value: 'Pro' } };

export const Loading: Story = { args: { loading: true, to: '/companies' } };

export const Failed: Story = {
  args: { error: true, onRetry: () => undefined, retryLabel: 'Try again', to: '/companies' },
};
