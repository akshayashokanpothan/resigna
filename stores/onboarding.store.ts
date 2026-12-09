import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Whether the person hid the first-run checklist on Home. Persisted per
 * browser; hydration is skipped so the server and first client render match,
 * and the shell rehydrates it like the other persisted stores.
 */
interface OnboardingState {
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      hidden: false,
      setHidden: (hidden) => set({ hidden }),
    }),
    {
      name: 'resigna-first-run-checklist',
      partialize: (state) => ({ hidden: state.hidden }),
      skipHydration: true,
    },
  ),
);
