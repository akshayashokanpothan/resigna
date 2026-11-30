import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WhatsNewState {
  /** The newest release note the person has dismissed or read. */
  seenId: string | null;
  markSeen: (id: string | null) => void;
}

/** Persisted per browser. Hydration is skipped so the server and first client render match. */
export const useWhatsNewStore = create<WhatsNewState>()(
  persist(
    (set) => ({
      seenId: null,
      markSeen: (id) => set({ seenId: id }),
    }),
    { name: 'resigna-whats-new', skipHydration: true },
  ),
);
