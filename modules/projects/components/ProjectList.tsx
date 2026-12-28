'use client';

import { FolderOpen } from '@/shared/icons';
import { useCallback } from 'react';
import { usePrefetchProject, useProjects } from '../hooks/use-projects';
import { partitionProjectsByStatus } from '../domain/project.domain';
import type { Project } from '../types/project.types';
import { PROJECT_ROW_GRID, ProjectCard } from './ProjectCard';
import { ProjectListSkeleton } from './ProjectListSkeleton';
import { NewProjectButton } from './NewProjectButton';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { cn } from '@/shared/utils/cn';

export type ProjectFilter = 'all' | 'active' | 'archived';

interface ProjectListProps {
  workspaceId: string;
  /** Which projects to show. Defaults to all, active first. */
  filter?: ProjectFilter;
  /** Extra prefetching on hover, focus or touch of a project (e.g. its research lists). */
  onProjectIntent?: (project: Project) => void;
}

export function ProjectList({ workspaceId, filter = 'all', onProjectIntent }: ProjectListProps) {
  const { data: projects, isLoading, isError, refetch } = useProjects(workspaceId);
  const prefetchProject = usePrefetchProject();
  const onIntent = useCallback(
    (project: Project) => {
      prefetchProject(project.id);
      onProjectIntent?.(project);
    },
    [prefetchProject, onProjectIntent],
  );

  if (isLoading) return <ProjectListSkeleton count={5} />;

  if (isError) return <NetworkError onRetry={() => refetch()} />;

  const { active, archived } = partitionProjectsByStatus(projects ?? []);

  if (active.length === 0 && archived.length === 0) {
    return (
      <EmptyState
        illustration="no-projects"
        title="No projects yet"
        description="A project brings the research for one study together: sources, evidence and the insights you draw from them."
        action={<NewProjectButton label="Create your first project" />}
      />
    );
  }

  const shown =
    filter === 'active' ? active : filter === 'archived' ? archived : [...active, ...archived];

  if (shown.length === 0) {
    return (
      <EmptyState
        icon={FolderOpen}
        title={filter === 'archived' ? 'No archived projects' : 'No active projects'}
        description={
          filter === 'archived'
            ? 'Projects you archive show up here, read-only.'
            : 'All your projects are archived. Create a new one or restore an archived project.'
        }
        action={filter === 'archived' ? undefined : <NewProjectButton />}
      />
    );
  }

  return (
    <div>
      {/* Column headings: visual only; each row reads as one link. */}
      <div
        aria-hidden="true"
        className={cn(
          PROJECT_ROW_GRID,
          'h-8 border-b border-border px-4 text-xs text-fg-secondary',
        )}
      >
        <span className="pl-7.5">Name</span>
        <span className="max-md:hidden">Status</span>
        <span className="max-md:hidden">Created</span>
        <span className="text-right md:text-left">Updated</span>
      </div>
      <div role="list" aria-label="Projects">
        {shown.map((project) => (
          <div key={project.id} role="listitem">
            <ProjectCard project={project} onIntent={onIntent} />
          </div>
        ))}
      </div>
    </div>
  );
}
