import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Guided tour state. Which screens each workspace has already toured persist; `replay` is a one-off request to show the current screen's touchpoints again.
 */
interface TourState {
  /** `${workspaceId}:${screen}` keys of screens already toured. */
  seen: Record<string, true>;
  replay: number;
  markSeen: (key: string) => void;
  requestReplay: (keysToClear?: string[]) => void;
}

export const useTourStore = create<TourState>()(
  persist(
    (set) => ({
      seen: {},
      replay: 0,
      markSeen: (key) => set((s) => ({ seen: { ...s.seen, [key]: true } })),
      requestReplay: (keysToClear = []) =>
        set((s) => {
          const seen = { ...s.seen };
          for (const k of keysToClear) delete seen[k];
          return { seen, replay: s.replay + 1 };
        }),
    }),
    {
      name: 'resigna-tour-v1',
      partialize: (s) => ({ seen: s.seen }),
      skipHydration: true,
    },
  ),
);
