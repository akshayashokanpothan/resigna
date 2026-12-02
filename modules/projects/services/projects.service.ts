import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseProjectRepository } from '../repositories/supabase-project.repository';
import type { ProjectRepository } from '../repositories/project.repository';
import type {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  TrashedProject,
} from '../types/project.types';
import type { ProjectDeleteSummary } from '../domain/project-delete.domain';

let _repo: ProjectRepository | null = null;
function getRepo(): ProjectRepository {
  if (!_repo) _repo = new SupabaseProjectRepository(createBrowserSupabaseClient());
  return _repo;
}

export const projectsService = {
  getAll: (workspaceId: string): Promise<Project[]> => getRepo().findAll(workspaceId),
  getById: (id: string): Promise<Project | null> => getRepo().findById(id),
  create: (input: CreateProjectInput): Promise<Project> => getRepo().create(input),
  update: (id: string, input: UpdateProjectInput): Promise<Project> => getRepo().update(id, input),
  deleteSummary: (id: string): Promise<ProjectDeleteSummary> => getRepo().deleteSummary(id),
  trash: (id: string, confirmation: string): Promise<string> => getRepo().trash(id, confirmation),
  restore: (id: string): Promise<void> => getRepo().restore(id),
  getTrashed: (workspaceId: string): Promise<TrashedProject[]> =>
    getRepo().findTrashed(workspaceId),
};
