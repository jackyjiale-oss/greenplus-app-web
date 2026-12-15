import { useEffect } from 'react';
import { create } from 'zustand';

/** Why the last sign-in was refused after it succeeded: no access to the portal, or the check failed. */
export type LoginNotice =
  | { kind: 'wrong-portal'; portal: 'console' | 'company' }
  | { kind: 'error'; portal: 'console' | 'company'; message: string };

interface LoginNoticeState {
  notice: LoginNotice | null;
  show: (notice: LoginNotice) => void;
  clear: () => void;
}

/**
 * The refusal the login page shows after it signs a user out again. It lives here, not in the page's
 * state: while the session exists, the portal guard swaps the page for a loader (company memberships
 * pending) and mounts a new one, which would lose the notice.
 */
export const useLoginNoticeStore = create<LoginNoticeState>()((set) => ({
  notice: null,
  show: (notice) => {
    set({ notice });
  },
  clear: () => {
    set({ notice: null });
  },
}));

/**
 * Clears the notice when the login routes are left. Mount it in the portal's guest layout, which stays
 * mounted while the guard swaps the page for a loader (so the notice survives that remount).
 */
export function useClearLoginNoticeOnLeave(): void {
  useEffect(
    () => () => {
      useLoginNoticeStore.getState().clear();
    },
    [],
  );
}
