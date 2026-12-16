import type { Locale } from '@/config/constants';
import enAccount from '@/locales/en/account.json';
import enAudit from '@/locales/en/audit.json';
import enAuth from '@/locales/en/auth.json';
import enCatalogue from '@/locales/en/catalogue.json';
import enCommon from '@/locales/en/common.json';
import enCompanies from '@/locales/en/companies.json';
import enCompanyDevices from '@/locales/en/companyDevices.json';
import enCompanyMembers from '@/locales/en/companyMembers.json';
import enDeliveries from '@/locales/en/deliveries.json';
import enErrors from '@/locales/en/errors.json';
import enFilesAdmin from '@/locales/en/filesAdmin.json';
import enRoles from '@/locales/en/roles.json';
import enServiceClients from '@/locales/en/serviceClients.json';
import enUsers from '@/locales/en/users.json';
import enValidation from '@/locales/en/validation.json';
import msAccount from '@/locales/ms/account.json';
import msAudit from '@/locales/ms/audit.json';
import msAuth from '@/locales/ms/auth.json';
import msCatalogue from '@/locales/ms/catalogue.json';
import msCommon from '@/locales/ms/common.json';
import msCompanies from '@/locales/ms/companies.json';
import msCompanyDevices from '@/locales/ms/companyDevices.json';
import msCompanyMembers from '@/locales/ms/companyMembers.json';
import msDeliveries from '@/locales/ms/deliveries.json';
import msErrors from '@/locales/ms/errors.json';
import msFilesAdmin from '@/locales/ms/filesAdmin.json';
import msRoles from '@/locales/ms/roles.json';
import msServiceClients from '@/locales/ms/serviceClients.json';
import msUsers from '@/locales/ms/users.json';
import msValidation from '@/locales/ms/validation.json';
import zhHansAccount from '@/locales/zh-Hans/account.json';
import zhHansAudit from '@/locales/zh-Hans/audit.json';
import zhHansAuth from '@/locales/zh-Hans/auth.json';
import zhHansCatalogue from '@/locales/zh-Hans/catalogue.json';
import zhHansCommon from '@/locales/zh-Hans/common.json';
import zhHansCompanies from '@/locales/zh-Hans/companies.json';
import zhHansCompanyDevices from '@/locales/zh-Hans/companyDevices.json';
import zhHansCompanyMembers from '@/locales/zh-Hans/companyMembers.json';
import zhHansDeliveries from '@/locales/zh-Hans/deliveries.json';
import zhHansErrors from '@/locales/zh-Hans/errors.json';
import zhHansFilesAdmin from '@/locales/zh-Hans/filesAdmin.json';
import zhHansRoles from '@/locales/zh-Hans/roles.json';
import zhHansServiceClients from '@/locales/zh-Hans/serviceClients.json';
import zhHansUsers from '@/locales/zh-Hans/users.json';
import zhHansValidation from '@/locales/zh-Hans/validation.json';
// plop:resources-imports

/** English is the source of truth: its keys define the TypeScript key types. */
const en = {
  account: enAccount,
  audit: enAudit,
  auth: enAuth,
  catalogue: enCatalogue,
  common: enCommon,
  companies: enCompanies,
  companyDevices: enCompanyDevices,
  companyMembers: enCompanyMembers,
  deliveries: enDeliveries,
  errors: enErrors,
  validation: enValidation,
  filesAdmin: enFilesAdmin,
  roles: enRoles,
  serviceClients: enServiceClients,
  users: enUsers,
  // plop:resources-en
};

/**
 * Every other locale must provide every English key (checked by the compiler and resources.test.ts).
 * End each locale's block with its `// plop:resources-<code>` line: the generators add a feature's
 * namespace there (docs/i18n.md, "Adding a language").
 */
const ms: typeof en = {
  account: msAccount,
  audit: msAudit,
  auth: msAuth,
  catalogue: msCatalogue,
  common: msCommon,
  companies: msCompanies,
  companyDevices: msCompanyDevices,
  companyMembers: msCompanyMembers,
  deliveries: msDeliveries,
  errors: msErrors,
  validation: msValidation,
  filesAdmin: msFilesAdmin,
  roles: msRoles,
  serviceClients: msServiceClients,
  users: msUsers,
  // plop:resources-ms
};

const zhHans: typeof en = {
  account: zhHansAccount,
  audit: zhHansAudit,
  auth: zhHansAuth,
  catalogue: zhHansCatalogue,
  common: zhHansCommon,
  companies: zhHansCompanies,
  companyDevices: zhHansCompanyDevices,
  companyMembers: zhHansCompanyMembers,
  deliveries: zhHansDeliveries,
  errors: zhHansErrors,
  validation: zhHansValidation,
  filesAdmin: zhHansFilesAdmin,
  roles: zhHansRoles,
  serviceClients: zhHansServiceClients,
  users: zhHansUsers,
  // plop:resources-zh-Hans
};

export const resources = { en, ms, 'zh-Hans': zhHans } satisfies Record<Locale, typeof en>;

export const defaultNS = 'common';
export type Namespace = keyof typeof en;
export const namespaces = Object.keys(en) as Namespace[];
