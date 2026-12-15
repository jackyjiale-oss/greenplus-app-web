import type { Meta, StoryObj } from '@storybook/react-vite';

import { EntityTabs } from './entity-tabs';

const meta = {
  title: 'UI/EntityTabs',
  component: EntityTabs,
  args: {
    tabs: [
      { id: 'overview', label: 'Overview', content: <p>Overview content</p> },
      { id: 'members', label: 'Members', content: <p>Members content</p> },
      { id: 'activity', label: 'Activity', content: <p>Activity content</p> },
    ],
  },
} satisfies Meta<typeof EntityTabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithDefaultTab: Story = { args: { defaultTab: 'members' } };
