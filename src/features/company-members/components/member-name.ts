import type { CompanyMember } from '../types';

/**
 * What to call a member: the display name if not empty, else the email if not empty, else `unknown`
 * (the translated "Unknown member").
 */
export function memberName(
  { displayName, email }: Pick<CompanyMember, 'displayName' | 'email'>,
  unknown: string,
): string {
  if (displayName) return displayName;
  if (email) return email;
  return unknown;
}
