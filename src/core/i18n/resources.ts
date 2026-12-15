import type { Locale } from '@/config/constants';
import enCommon from '@/locales/en/common.json';
import enErrors from '@/locales/en/errors.json';
import enItems from '@/locales/en/items.json';
import enValidation from '@/locales/en/validation.json';
import msCommon from '@/locales/ms/common.json';
import msErrors from '@/locales/ms/errors.json';
import msItems from '@/locales/ms/items.json';
import msValidation from '@/locales/ms/validation.json';
import zhHansCommon from '@/locales/zh-Hans/common.json';
import zhHansErrors from '@/locales/zh-Hans/errors.json';
import zhHansItems from '@/locales/zh-Hans/items.json';
import zhHansValidation from '@/locales/zh-Hans/validation.json';
// plop:resources-imports

/** English is the source of truth: its keys define the TypeScript key types. */
const en = {
  common: enCommon,
  errors: enErrors,
  validation: enValidation,
  items: enItems,
  // plop:resources-en
};

/**
 * Every other locale must provide every English key (checked by the compiler and resources.test.ts).
 * End each locale's block with its `// plop:resources-<code>` line: the generators add a feature's
 * namespace there (docs/i18n.md, "Adding a language").
 */
const ms: typeof en = {
  common: msCommon,
  errors: msErrors,
  validation: msValidation,
  items: msItems,
  // plop:resources-ms
};

const zhHans: typeof en = {
  common: zhHansCommon,
  errors: zhHansErrors,
  validation: zhHansValidation,
  items: zhHansItems,
  // plop:resources-zh-Hans
};

export const resources = { en, ms, 'zh-Hans': zhHans } satisfies Record<Locale, typeof en>;

export const defaultNS = 'common';
export type Namespace = keyof typeof en;
export const namespaces = Object.keys(en) as Namespace[];
