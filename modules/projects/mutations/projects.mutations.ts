import { useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsService } from '../services/projects.service';
import type { Project, UpdateProjectInput } from '../types/project.types';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';

const PROJECT_LIMIT_MESSAGE =
  'Free workspaces keep 3 active projects. Archive one, or upgrade in Settings → Billing.';

/** The database refuses a 4th active project on Free (migration 0030). */
const isProjectLimit = (error: unknown) =>
  error instanceof Error && error.message.includes('project_limit');

export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: projectsService.create,
    onSuccess: (project) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all(project.workspaceId) });
      queryClient.setQueryData(queryKeys.projects.detail(project.id), project);
      toast.success('Project created');
    },
    onError: (error) => {
      toast.error(
        isProjectLimit(error)
          ? PROJECT_LIMIT_MESSAGE
          : 'Could not create the project. Please try again.',
        error,
      );
    },
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProjectInput }) =>
      projectsService.update(id, input),
    // Optimistic: show the new name, description or archived state at once instead of after a
    // round trip to the database, and roll back if the write fails.
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.projects.root() });
      const snapshot = queryClient.getQueriesData<Project[] | Project | null>({
        queryKey: queryKeys.projects.root(),
      });
      queryClient.setQueriesData<Project[] | Project | null>(
        { queryKey: queryKeys.projects.root() },
        (data) => {
          if (Array.isArray(data)) {
            return data.map((project) => (project.id === id ? { ...project, ...input } : project));
          }
          return data && data.id === id ? { ...data, ...input } : data;
        },
      );
      return { snapshot };
    },
    onSuccess: (project) => {
      queryClient.setQueryData(queryKeys.projects.detail(project.id), project);
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all(project.workspaceId) });
    },
    onError: (error, _vars, context) => {
      context?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data));
      toast.error(
        isProjectLimit(error)
          ? PROJECT_LIMIT_MESSAGE
          : 'Could not save the project. Please try again.',
        error,
      );
    },
  });
}

/**
 * Moves an archived project to the trash (migration 0028). The server checks the
 * confirmation phrase and the caller's role again.
 */
export function useTrashProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, confirmation }: { id: string; confirmation: string }) =>
      projectsService.trash(id, confirmation),
    onSuccess: (_purgeAfter, { id }) => {
      // Drop it from every project list at once; the trash list refetches.
      queryClient.setQueriesData<Project[] | Project | null>(
        { queryKey: queryKeys.projects.root() },
        (data) => (Array.isArray(data) ? data.filter((project) => project.id !== id) : data),
      );
      queryClient.removeQueries({ queryKey: queryKeys.projects.detail(id) });
      queryClient.removeQueries({ queryKey: queryKeys.projects.deleteSummary(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Could not delete the project. Please try again.',
        error,
      );
    },
  });
}

export function useRestoreProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => projectsService.restore(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() });
    },
    onError: (error) => {
      toast.error(
        isProjectLimit(error)
          ? PROJECT_LIMIT_MESSAGE
          : 'Could not restore the project. Please try again.',
        error,
      );
    },
  });
}
