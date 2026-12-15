import type { Meta, StoryObj } from '@storybook/react-vite';

import { DetailList } from './detail-list';

const meta = { title: 'UI/DetailList', component: DetailList } satisfies Meta<typeof DetailList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    items: [
      { label: 'Name', value: 'Acme Sdn Bhd' },
      { label: 'Registration number', value: '202001012345' },
      { label: 'Phone', value: null },
      { label: 'Seats', value: 12 },
    ],
  },
};
