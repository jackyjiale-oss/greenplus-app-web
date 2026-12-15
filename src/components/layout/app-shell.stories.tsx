import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { Home, Package } from '@/components/ui/icons';
import { AuthProvider, type AuthStrategy } from '@/core/auth';
import type { SessionUser } from '@/stores/session-store';

import { AppShell } from './app-shell';
import { PageHeader } from './page-header';

const demoUser: SessionUser = {
  id: 'demo',
  name: 'Demo User',
  email: 'demo@example.com',
  roles: ['Admin'],
  locale: 'en',
  permissions: ['auth.user.view'],
};

/** A strategy that is always signed in, so the shell renders without an API. */
const storyStrategy: AuthStrategy = {
  login: () => Promise.resolve({ kind: 'signed-in', user: demoUser }),
  verifyMfa: () => Promise.resolve(demoUser),
  stepUp: () => Promise.resolve(),
  logout: () => Promise.resolve(),
  fetchCurrentUser: () => Promise.resolve(demoUser),
  refresh: () => Promise.resolve(),
  prepareRequest: (config) => config,
};

const queryClient = new QueryClient();

const meta = {
  title: 'Layout/AppShell',
  component: AppShell,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider strategy={storyStrategy}>
          <Story />
        </AuthProvider>
      </QueryClientProvider>
    ),
  ],
  args: {
    navItems: [
      { labelKey: 'nav.home', icon: Home, to: '/', end: true },
      { labelKey: 'nav.users', icon: Package, to: '/users', permission: 'auth.user.view' },
    ],
    homePath: '/',
    userMenu: { signOutTo: '/login', accountPath: '/account' },
    children: <PageHeader title="Console" description="Page content renders here." />,
  },
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A portal control in the header, as the company admin portal puts its company switcher there. */
export const WithHeaderExtras: Story = {
  args: {
    headerExtras: <span className="text-sm text-muted-foreground">Acme Sdn Bhd</span>,
  },
};
