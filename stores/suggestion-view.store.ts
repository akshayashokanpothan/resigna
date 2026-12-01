import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * How AI suggestions are shown: "grid" (full cards, the default) or "list"
 * (one line each, details under a chevron). One choice for the whole app,
 * persisted per browser; hydration is skipped so the server and first client
 * render match, and the shell rehydrates it like the appearance store.
 */
export type SuggestionView = 'grid' | 'list';

interface SuggestionViewState {
  view: SuggestionView;
  setView: (view: SuggestionView) => void;
}

export const useSuggestionViewStore = create<SuggestionViewState>()(
  persist(
    (set) => ({
      view: 'grid',
      setView: (view) => set({ view }),
    }),
    {
      name: 'resigna-suggestion-view',
      partialize: (state) => ({ view: state.view }),
      skipHydration: true,
    },
  ),
);

export const useSuggestionView = () => useSuggestionViewStore((s) => s.view);
