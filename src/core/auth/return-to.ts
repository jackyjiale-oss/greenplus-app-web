export interface SafeReturnToOptions {
  /** Where to go when `value` is missing or unsafe. */
  fallback: string;
  /** Narrows the accepted paths, e.g. to one portal. A rejected path yields `fallback`. */
  within?: (path: string) => boolean;
}

/**
 * Only same-origin, relative paths may be used as post-login destinations (prevents open redirects).
 * "//evil.example" and "/\evil.example" are protocol-relative tricks and are rejected. So is any
 * path that does not stay on this origin once parsed: browsers drop tabs and line breaks inside a
 * URL, which turns "/<TAB>/evil.example" into "//evil.example". With `within`, a path the check
 * rejects (a page of another portal) also yields `fallback`.
 */
export function safeReturnTo(
  value: string | null | undefined,
  { fallback, within }: SafeReturnToOptions,
): string {
  if (!value?.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    // Judge the path the browser will resolve, not the raw text ("/c/../console").
    if (within && !within(url.pathname)) return fallback;
  } catch {
    return fallback;
  }
  return value;
}
