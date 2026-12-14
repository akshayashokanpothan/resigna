import { create } from 'zustand';

/**
 * Whose work a project's lists show: everyone (the default, mixed), just me, one person, or the
 * AI's. Kept per project for the visit so the filter follows you from Observations to Themes.
 */
interface AuthorFilterState {
  byProject: Record<string, string>;
  set: (projectId: string, filter: string) => void;
}

export const useAuthorFilterStore = create<AuthorFilterState>((set) => ({
  byProject: {},
  set: (projectId, filter) => set((s) => ({ byProject: { ...s.byProject, [projectId]: filter } })),
}));
