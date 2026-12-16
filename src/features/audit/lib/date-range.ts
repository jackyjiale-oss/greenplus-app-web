import { z } from 'zod';

/** A calendar day in the URL: `yyyy-MM-dd`. Anything else parses to `undefined` (unset). */
export const dayParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

/** True when To is earlier than From; the page then sends nothing and says so next to To. */
export const isRangeInvalid = (from: string | undefined, to: string | undefined): boolean =>
  from !== undefined && to !== undefined && to < from;

/** The local date at `hours:minutes:seconds.ms` of a `yyyy-MM-dd` day, or undefined if it is not one. */
function localTime(
  day: string | undefined,
  time: [number, number, number, number],
): Date | undefined {
  if (!day) return undefined;
  const [year, month, date] = day.split('-').map(Number);
  return year && month && date ? new Date(year, month - 1, date, ...time) : undefined;
}

/** A local calendar day as a `Date` at local midnight (for the date pickers). */
export const dayToDate = (day: string | undefined): Date | undefined =>
  localTime(day, [0, 0, 0, 0]);

/**
 * The API's `from` and `to` for a range of whole local days. The API reads a bare date as UTC midnight, which
 * would drop the chosen To day, so both ends are sent as instants with an offset: From is the local start of
 * its day, To the local end (23:59:59.999) of its day. A missing or malformed day is left out.
 */
export function dayRangeParams(
  from: string | undefined,
  to: string | undefined,
): { from?: string; to?: string } {
  const start = localTime(from, [0, 0, 0, 0]);
  const end = localTime(to, [23, 59, 59, 999]);
  return {
    ...(start ? { from: start.toISOString() } : {}),
    ...(end ? { to: end.toISOString() } : {}),
  };
}
