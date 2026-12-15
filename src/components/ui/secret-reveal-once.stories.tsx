import type { Meta, StoryObj } from '@storybook/react-vite';

import { SecretRevealOnce } from './secret-reveal-once';

const meta = {
  title: 'UI/SecretRevealOnce',
  component: SecretRevealOnce,
  args: { label: 'Client secret', secret: 'gp_live_3f9a1c7e5b2d4a60' },
} satisfies Meta<typeof SecretRevealOnce>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Several: Story = {
  args: { label: 'Recovery codes', secret: ['aaaa-1111', 'bbbb-2222', 'cccc-3333'] },
};
