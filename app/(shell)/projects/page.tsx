'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus } from '@/shared/icons';
import { SharedWithYou } from '@/modules/collaboration';
import { useFirstWorkspace } from '@/modules/workspace';
import {
  ProjectList,
  ProjectListSkeleton,
  TrashList,
  useProjects,
  useTrashedProjects,
} from '@/modules/projects';
import type { ProjectFilter } from '@/modules/projects';
import { partitionProjectsByStatus } from '@/modules/projects';
import { usePrefetchProjectResearch } from '@/modules/research';
import { PageActions } from '@/modules/shell';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Tabs } from '@/shared/components/Tabs';
import { useProjectDialogStore } from '@/stores/project-dialog.store';

type ProjectsView = ProjectFilter | 'trash';

export default function ProjectsPage() {
  // ?view=trash (after a delete) needs the search params, which only render on the client.
  return (
    <Suspense>
      <ProjectsPageView />
    </Suspense>
  );
}

function ProjectsPageView() {
  const searchParams = useSearchParams();
  const {
    workspace,
    isLoading: isWorkspaceLoading,
    isError: isWorkspaceError,
    refetch: refetchWorkspace,
  } = useFirstWorkspace();
  const { data: projects } = useProjects(workspace?.id);
  const prefetchResearch = usePrefetchProjectResearch();
  const openCreate = useProjectDialogStore((s) => s.openCreate);
  const [filter, setFilter] = useState<ProjectsView>(() =>
    searchParams.get('view') === 'trash' ? 'trash' : 'all',
  );
  const { data: trashed } = useTrashedProjects(workspace?.id);
  const { active, archived } = partitionProjectsByStatus(projects ?? []);

  return (
    <>
      <h1 className="sr-only">Projects</h1>
      <PageActions>
        {(workspace?.role ?? 'member') !== 'viewer' && (
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={Plus}
            onClick={openCreate}
            disabled={!workspace}
          >
            New project
          </Button>
        )}
      </PageActions>

      <SharedWithYou />

      <Tabs
        label="Filter projects"
        variant="pill"
        listClassName="px-4"
        value={filter}
        onValueChange={(id) => setFilter(id as ProjectsView)}
        items={[
          {
            id: 'all',
            label: 'All projects',
            count: projects ? active.length + archived.length : undefined,
          },
          { id: 'active', label: 'Active', count: projects ? active.length : undefined },
          { id: 'archived', label: 'Archived', count: projects ? archived.length : undefined },
          { id: 'trash', label: 'Trash', count: trashed?.length || undefined },
        ]}
      >
        {() =>
          isWorkspaceLoading ? (
            <ProjectListSkeleton count={5} />
          ) : isWorkspaceError ? (
            <NetworkError onRetry={() => refetchWorkspace()} />
          ) : workspace && filter === 'trash' ? (
            <TrashList workspaceId={workspace.id} />
          ) : workspace ? (
            <ProjectList
              workspaceId={workspace.id}
              filter={filter === 'trash' ? 'all' : filter}
              onProjectIntent={(project) => prefetchResearch(project.id)}
            />
          ) : (
            <EmptyState
              title="No workspace found"
              description="Your account doesn't have a workspace yet. Try signing out and back in."
            />
          )
        }
      </Tabs>
    </>
  );
}
