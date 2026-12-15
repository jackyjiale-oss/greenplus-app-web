import type { Meta, StoryObj } from '@storybook/react-vite';

import { NotFoundState } from './not-found-state';

const meta = { title: 'Feedback/NotFoundState', component: NotFoundState } satisfies Meta<
  typeof NotFoundState
>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Inside a portal shell, with a way back to its home. */
export const Default: Story = { args: { backTo: { to: '/console', label: 'Back to home' } } };

/** Without `backTo` there is no link. */
export const WithoutLink: Story = {};

/** A detail page whose record does not exist overrides the copy. */
export const CustomCopy: Story = {
  args: { title: 'Item not found', description: 'It may have been deleted.' },
};

/** When the view is the whole page, as for a router-level 404, its title is the page's h1. */
export const AsWholePage: Story = {
  args: { headingLevel: 1, backTo: { to: '/login', label: 'Go to sign in' } },
};
