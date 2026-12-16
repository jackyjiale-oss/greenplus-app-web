import type { NavItem } from '@/components/layout';
import {
  Apps,
  AuditTrail,
  Company,
  Dashboard,
  Deliveries,
  Devices,
  Files,
  Home,
  Members,
  Package,
  Roles,
  ServiceClients,
  SignInLog,
} from '@/components/ui/icons';
import { paths } from '@/config/paths';
// plop:nav-imports

/**
 * The staff console's sidebar, in order (spec §5.5). Items with `permission` are hidden from users
 * without it. The generators add their pages here.
 */
export const consoleNavigation: NavItem[] = [
  { labelKey: 'nav.home', icon: Home, to: paths.console.home(), end: true },
  {
    labelKey: 'nav.companies',
    icon: Company,
    to: paths.console.companies(),
    permission: 'cloudverify.company.view',
  },
  {
    labelKey: 'nav.catalogue',
    icon: Package,
    to: paths.console.catalogueApps(),
    permission: 'cloudverify.company.view',
  },
  {
    labelKey: 'nav.serviceClients',
    icon: ServiceClients,
    to: paths.console.serviceClients(),
    permission: 'cloudverify.service_client.manage',
  },
  {
    labelKey: 'nav.users',
    icon: Members,
    to: paths.console.users(),
    permission: 'auth.user.view',
  },
  {
    labelKey: 'nav.roles',
    icon: Roles,
    to: paths.console.roles(),
    permission: 'auth.role.view',
  },
  {
    labelKey: 'nav.auditTrails',
    icon: AuditTrail,
    to: paths.console.auditTrails(),
    permission: 'audit.trails.view',
  },
  {
    labelKey: 'nav.signIns',
    icon: SignInLog,
    to: paths.console.signIns(),
    permission: 'auth.audit.view',
  },
  {
    labelKey: 'nav.deliveries',
    icon: Deliveries,
    to: paths.console.deliveries(),
    permission: 'notifications.delivery.view',
  },
  {
    labelKey: 'nav.files',
    icon: Files,
    to: paths.console.files(),
    permission: 'files.files.view',
  },
  // plop:nav
];

/** The company admin portal's sidebar for one company, in order. */
export function companyNavigation(companyId: string): NavItem[] {
  return [
    { labelKey: 'nav.overview', icon: Dashboard, to: paths.company.home(companyId), end: true },
    { labelKey: 'nav.members', icon: Members, to: paths.company.members(companyId) },
    { labelKey: 'nav.devices', icon: Devices, to: paths.company.devices(companyId) },
    { labelKey: 'nav.apps', icon: Apps, to: paths.company.apps(companyId) },
  ];
}
