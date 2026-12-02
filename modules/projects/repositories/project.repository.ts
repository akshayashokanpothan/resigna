import type {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  TrashedProject,
} from '../types/project.types';
import type { ProjectDeleteSummary } from '../domain/project-delete.domain';

/**
 * Project repository interface.
 * Application layer depends on this — never on Supabase directly.
 */
export interface ProjectRepository {
  findAll(workspaceId: string): Promise<Project[]>;
  findById(id: string): Promise<Project | null>;
  create(input: CreateProjectInput): Promise<Project>;
  update(id: string, input: UpdateProjectInput): Promise<Project>;
  /** What deleting the project removes, and whether the caller may. */
  deleteSummary(id: string): Promise<ProjectDeleteSummary>;
  /** Moves an archived project to the trash. Returns when it will be removed for good. */
  trash(id: string, confirmation: string): Promise<string>;
  restore(id: string): Promise<void>;
  findTrashed(workspaceId: string): Promise<TrashedProject[]>;
}
