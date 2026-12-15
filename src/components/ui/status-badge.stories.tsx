import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatusBadge } from './status-badge';

const tone = {
  active: 'success',
  pending: 'warning',
  disabled: 'danger',
  archived: 'neutral',
} as const;

const meta = {
  title: 'UI/StatusBadge',
  component: StatusBadge,
  args: { tone, status: 'active', label: 'Active' },
  argTypes: { status: { control: 'select', options: Object.keys(tone) } },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const AllTones: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {Object.keys(tone).map((status) => (
        <StatusBadge key={status} {...args} status={status} label={status} />
      ))}
    </div>
  ),
};
