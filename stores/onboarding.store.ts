import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Which workspaces had the first-run checklist hidden on Home. Kept per
 * workspace (not per browser) so a new account on the same browser starts
 * with it showing. Persisted; hydration is skipped so the server and first
 * client render match, and the shell rehydrates it like the other stores.
 */
interface OnboardingState {
  hiddenByWorkspace: Record<string, true>;
  /** Workspaces whose first-visit welcome dialog was shown and closed. */
  welcomeSeen: Record<string, true>;
  markWelcomeSeen: (workspaceId: string) => void;
  setHidden: (workspaceId: string, hidden: boolean) => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      hiddenByWorkspace: {},
      welcomeSeen: {},
      markWelcomeSeen: (workspaceId) =>
        set((state) => ({ welcomeSeen: { ...state.welcomeSeen, [workspaceId]: true } })),
      setHidden: (workspaceId, hidden) =>
        set((state) => {
          const next = { ...state.hiddenByWorkspace };
          if (hidden) next[workspaceId] = true;
          else delete next[workspaceId];
          return { hiddenByWorkspace: next };
        }),
    }),
    {
      name: 'resigna-first-run-checklist-v2',
      partialize: (state) => ({
        hiddenByWorkspace: state.hiddenByWorkspace,
        welcomeSeen: state.welcomeSeen,
      }),
      skipHydration: true,
    },
  ),
);
