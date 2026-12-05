import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * The early-access banner and the "Report an issue" dialog. Whether the banner was
 * closed is kept per browser (hydration is skipped so the server and first client
 * render match; the shell rehydrates it). The dialog's open state is not saved.
 * Change BANNER_VERSION to show the banner again to everyone.
 */
export const BANNER_VERSION = 1;

interface FeedbackState {
  bannerClosedVersion: number;
  dialogOpen: boolean;
  closeBanner: () => void;
  openDialog: () => void;
  closeDialog: () => void;
}

export const useFeedbackStore = create<FeedbackState>()(
  persist(
    (set) => ({
      bannerClosedVersion: 0,
      dialogOpen: false,
      closeBanner: () => set({ bannerClosedVersion: BANNER_VERSION }),
      openDialog: () => set({ dialogOpen: true }),
      closeDialog: () => set({ dialogOpen: false }),
    }),
    {
      name: 'resigna-feedback',
      partialize: (state) => ({ bannerClosedVersion: state.bannerClosedVersion }),
      skipHydration: true,
    },
  ),
);
