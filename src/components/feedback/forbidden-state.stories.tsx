import type { Meta, StoryObj } from '@storybook/react-vite';

import { ForbiddenState } from './forbidden-state';

const meta = { title: 'Feedback/ForbiddenState', component: ForbiddenState } satisfies Meta<
  typeof ForbiddenState
>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Under a page title. */
export const Default: Story = {};

/** With a way out, as for a company the user does not administer. */
export const WithLink: Story = {
  args: { headingLevel: 1, backTo: { to: '/select-company', label: 'Choose a company' } },
};

/** What <RequirePermission> renders when the signed-in user lacks the permission: the whole page. */
export const AsWholePage: Story = { args: { headingLevel: 1 } };
