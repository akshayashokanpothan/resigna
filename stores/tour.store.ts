import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TourStyle } from '@/modules/onboarding/domain/tour.domain';

/**
 * Guided tour state. Which screens each workspace has already toured and the tour style
 * persist; `replay` is a one-off request to show the current screen's touchpoints again.
 * The style switch is a BA-only comparison (20 Dec 2026) and goes once Akshay picks one.
 */
interface TourState {
  style: TourStyle;
  /** `${workspaceId}:${screen}` keys of screens already toured. */
  seen: Record<string, true>;
  replay: number;
  setStyle: (style: TourStyle) => void;
  markSeen: (key: string) => void;
  requestReplay: (keysToClear?: string[]) => void;
}

export const useTourStore = create<TourState>()(
  persist(
    (set) => ({
      style: 'pills',
      seen: {},
      replay: 0,
      setStyle: (style) => set({ style }),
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
      partialize: (s) => ({ style: s.style, seen: s.seen }),
      skipHydration: true,
    },
  ),
);
