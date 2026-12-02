// modules/projects/index.ts — Public API
export type {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  TrashedProject,
} from './types/project.types';
export type { ProjectDeleteSummary } from './domain/project-delete.domain';
export type { ProjectFormValues } from './schemas/project.schema';
export type { ProjectRepository } from './repositories/project.repository';
export { projectsService } from './services/projects.service';
export {
  useProjects,
  useProject,
  usePrefetchProject,
  useTrashedProjects,
} from './hooks/use-projects';
export { useRestoreProject } from './mutations/projects.mutations';
export { partitionProjectsByStatus } from './domain/project.domain';
export { useCreateProjectFlow, useProjectActions } from './hooks/use-project-actions';
export { ProjectCard } from './components/ProjectCard';
export { ProjectList } from './components/ProjectList';
export type { ProjectFilter } from './components/ProjectList';
export { ProjectListSkeleton } from './components/ProjectListSkeleton';
export { CreateProjectDialog } from './components/CreateProjectDialog';
export { EditProjectDialog } from './components/EditProjectDialog';
export { NewProjectButton } from './components/NewProjectButton';
export { DeleteProjectDialog } from './components/DeleteProjectDialog';
export { TrashList } from './components/TrashList';
