import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Page layout preference, chosen in Settings → Appearance.
 * - full ("Default"): edge-to-edge content in a floating panel (Linear-style), Resigna's default.
 * - compact ("Compact"): the earlier layout, with page content in a centred, narrower column.
 */
export type LayoutDensity = 'full' | 'compact';

interface AppearanceState {
  layout: LayoutDensity;
  setLayout: (layout: LayoutDensity) => void;
}

/**
 * Persisted to localStorage, so the choice is per browser. Hydration is skipped at creation
 * so the first client render matches the server (always "full"); the shell rehydrates before
 * the first paint after hydration, like the sidebar store.
 */
export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      layout: 'full',
      setLayout: (layout) => set({ layout }),
    }),
    {
      name: 'resigna-appearance',
      partialize: (state) => ({ layout: state.layout }),
      skipHydration: true,
    },
  ),
);
