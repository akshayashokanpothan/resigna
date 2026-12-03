import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Which workspace the person is working in, when they belong to more than one
 * (their own, plus any they were invited to). Persisted per browser. When the
 * saved id is not one of theirs any more (removed, left), the app falls back to
 * their own workspace.
 */
interface WorkspaceChoiceState {
  activeWorkspaceId: string | null;
  setActiveWorkspaceId: (id: string | null) => void;
}

export const useWorkspaceChoiceStore = create<WorkspaceChoiceState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      setActiveWorkspaceId: (id) => set({ activeWorkspaceId: id }),
    }),
    {
      name: 'resigna-active-workspace',
      partialize: (s) => ({ activeWorkspaceId: s.activeWorkspaceId }),
    },
  ),
);
