import { type Locale, matchLocale } from '@/config/constants';

export { matchLocale };

export interface DetectLocaleInput {
  /** The user's saved choice (from storage). Not trusted to be a string. */
  saved: unknown;
  /** `navigator.languages`. */
  browser: readonly string[];
  /** `env.VITE_DEFAULT_LOCALE`. */
  fallback: Locale;
}

/** Detection order (spec §7.6): saved preference → browser languages → VITE_DEFAULT_LOCALE. */
export function detectLocale({ saved, browser, fallback }: DetectLocaleInput): Locale {
  return matchLocale(saved) ?? browser.map(matchLocale).find(Boolean) ?? fallback;
}
