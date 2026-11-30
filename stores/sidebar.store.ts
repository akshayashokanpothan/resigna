import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_WIDTH } from '@/shared/constants/app.constants';

interface SidebarState {
  isCollapsed: boolean;
  toggle: () => void;
  collapse: () => void;
  expand: () => void;
}

/** The sidebar's width for a collapsed state, so width and content always match. */
export function sidebarWidth(isCollapsed: boolean): number {
  return isCollapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;
}

/**
 * Sidebar UI state.
 * Persisted to localStorage so collapse state survives page refresh. Hydration
 * is skipped at creation so the first client render matches the server (always
 * expanded); the Sidebar rehydrates before the first paint after hydration.
 */
export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      isCollapsed: false,
      toggle: () => set((state) => ({ isCollapsed: !state.isCollapsed })),
      collapse: () => set({ isCollapsed: true }),
      expand: () => set({ isCollapsed: false }),
    }),
    {
      name: 'resigna-sidebar',
      partialize: (state) => ({ isCollapsed: state.isCollapsed }),
      skipHydration: true,
    },
  ),
);
