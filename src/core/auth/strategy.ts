import { tokenStrategy } from './token-strategy';
import type { AuthStrategy } from './types';

/**
 * The active authentication strategy: the ONE line to change when switching (docs/auth.md).
 * The app uses the API's bearer tokens, with an MFA challenge at sign-in (docs/auth.md).
 */
export const authStrategy: AuthStrategy = tokenStrategy;
