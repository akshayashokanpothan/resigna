'use client';

import { Suspense, useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Trash2, Users } from '@/shared/icons';
import { useRouter } from 'next/navigation';
import {
  DeleteProjectDialog,
  EditProjectDialog,
  useProject,
  useProjectActions,
  useRestoreProject,
} from '@/modules/projects';
import { toast } from '@/shared/utils/toast';
import { ProjectResearch, usePrefetchProjectResearch } from '@/modules/research';
import Link from 'next/link';
import { buttonVariants } from '@/shared/components/Button';
import { Notification } from '@/shared/components/Notification';
import { ROUTES } from '@/shared/constants/routes';
import { IconButton } from '@/shared/components/IconButton';
import { PageActions } from '@/modules/shell';
import {
  GuestBanner,
  ProjectAccessDialog,
  useGuestAccess,
  useProjectPeople,
} from '@/modules/collaboration';
import { useWorkspaceAccess } from '@/modules/workspace';
import { ProjectOverview } from './ProjectOverview';
import { Skeleton } from '@/shared/components/Skeleton';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';

/** Client view for /projects/[id]; the page file stays a Server Component so the route can be static. */
export function ProjectDetailView({ projectId }: { projectId: string }) {
  const { data: project, isLoading, isError, refetch } = useProject(projectId);
  const prefetchResearch = usePrefetchProjectResearch();

  // Start the studies, sources and participants requests now, in parallel with the project
  // request, instead of waiting for the project to load before the research tab asks for them.
  useEffect(() => {
    prefetchResearch(projectId);
  }, [prefetchResearch, projectId]);
  const { setArchived, isPending } = useProjectActions(project);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showPeople, setShowPeople] = useState(false);
  const guest = useGuestAccess(projectId);
  const { canManage } = useWorkspaceAccess();
  const { people } = useProjectPeople(projectId);
  const router = useRouter();
  const restore = useRestoreProject();

  if (isLoading) {
    return (
      <div className="px-6 py-8 lg:px-12" role="status" aria-live="polite">
        <span className="sr-only">Loading project</span>
        <Skeleton className="mb-3 h-7 w-64" />
        <Skeleton className="mb-8 h-4 w-96" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  if (isError) {
    return <NetworkError onRetry={() => refetch()} />;
  }

  if (!project) {
    return (
      <NotFound
        resource="Project"
        action={
          <Link href={ROUTES.projects} className={buttonVariants({ variant: 'secondary' })}>
            Back to projects
          </Link>
        }
      />
    );
  }

  const isArchived = project.status === 'archived';

  return (
    <>
      <PageActions>
        <IconButton
          icon={Users}
          label={`People with access (${people.length || 1})`}
          size="sm"
          onClick={() => setShowPeople(true)}
        />
        {!guest.isGuest && (
          <IconButton
            icon={Pencil}
            label="Edit project"
            size="sm"
            onClick={() => setIsEditing(true)}
            disabled={isPending}
          />
        )}
        {!guest.isGuest && (
          <IconButton
            icon={isArchived ? ArchiveRestore : Archive}
            label={isArchived ? 'Restore project' : 'Archive project'}
            size="sm"
            onClick={() => setArchived(!isArchived)}
            disabled={isPending}
          />
        )}
        {isArchived && !guest.isGuest && (
          <IconButton
            icon={Trash2}
            label="Delete project"
            size="sm"
            onClick={() => setIsDeleting(true)}
            disabled={isPending}
          />
        )}
      </PageActions>

      <GuestBanner projectId={project.id} />

      {isArchived && (
        <Notification tone="info" title="This project is archived" className="m-4 mb-0">
          It is read-only and hidden from your active projects. Restore it to keep working on it, or
          delete it if you no longer need it.
        </Notification>
      )}

      <Suspense>
        <ProjectResearch
          projectId={project.id}
          readOnly={isArchived || guest.role === 'viewer'}
          overview={({ newStudy }) => <ProjectOverview project={project} onNewStudy={newStudy} />}
        />
      </Suspense>

      <ProjectAccessDialog
        open={showPeople}
        onClose={() => setShowPeople(false)}
        projectId={project.id}
        projectName={project.name}
        canManage={canManage && !guest.isGuest}
      />
      <EditProjectDialog project={project} open={isEditing} onClose={() => setIsEditing(false)} />
      <DeleteProjectDialog
        project={project}
        open={isDeleting}
        onClose={() => setIsDeleting(false)}
        onDeleted={() => {
          setIsDeleting(false);
          router.push(ROUTES.projectsTrash);
          toast.success(`${project.name} moved to the trash`, {
            description: 'Owners and admins can restore it for 30 days.',
            action: {
              label: 'Undo',
              onClick: () => {
                void restore.mutateAsync(project.id).then(
                  () => toast.success(`${project.name} restored`),
                  () => undefined,
                );
              },
            },
          });
        }}
      />
    </>
  );
}
