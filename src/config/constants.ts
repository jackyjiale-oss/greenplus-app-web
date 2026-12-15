/** App-wide constants. Environment-specific values belong in `env` (./env.ts), not here. */

/** Version and git SHA of this build, injected by `define` in vite.config.ts. */
export const APP_VERSION = __APP_VERSION__;
export const GIT_SHA = __GIT_SHA__;

/** Locales with bundled translations in src/locales/<locale>/. */
export const SUPPORTED_LOCALES = ['en', 'ms', 'zh-Hans'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** Narrows any value to a bundled locale code. */
export const isLocale = (value: unknown): value is Locale =>
  (SUPPORTED_LOCALES as readonly unknown[]).includes(value);

/**
 * Maps a BCP 47 language tag ('ms-MY', 'zh-CN') to a bundled locale, or undefined. An exact match
 * ignores case ('zh-hans' gives 'zh-Hans'); otherwise the base language decides: 'zh*' is Simplified
 * Chinese, because that is the only Chinese bundled. The tag is not trusted to be a string: the saved
 * choice comes from storage, which anything can write to.
 */
export function matchLocale(tag: unknown): Locale | undefined {
  if (typeof tag !== 'string') return undefined;
  const lower = tag.toLowerCase();
  const exact = SUPPORTED_LOCALES.find((locale) => locale.toLowerCase() === lower);
  if (exact) return exact;
  switch (lower.split('-')[0]) {
    case 'zh':
      return 'zh-Hans';
    case 'ms':
      return 'ms';
    case 'en':
      return 'en';
    default:
      return undefined;
  }
}

/** Loading indicators wait this long before appearing, so fast responses never flash a skeleton. */
export const SKELETON_DELAY_MS = 200;

/**
 * Suspense fallbacks wait this long. React holds a Suspense reveal ~300 ms after the fallback mounts,
 * so the delay must exceed that for fast responses never to flash a loader.
 */
export const SUSPENSE_FALLBACK_DELAY_MS = 350;

/** DataTable pagination defaults (`DEFAULT_PAGE_SIZE` must be one of `PAGE_SIZE_OPTIONS`). */
export const DEFAULT_PAGE_SIZE = 10;
export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

/** Identical toasts fired within this window are shown once (e.g. many parallel requests failing). */
export const TOAST_DEDUPE_WINDOW_MS = 2_000;

/** Default timeout for API requests. */
export const HTTP_TIMEOUT_MS = 30_000;

/** Default TanStack Query stale time: data younger than this is served without refetching. */
export const QUERY_STALE_TIME_MS = 30_000;

/** How long search inputs wait after the last keystroke before querying. */
export const SEARCH_DEBOUNCE_MS = 300;
