'use client';

import Link from 'next/link';
import { Layers, UserRound } from 'lucide-react';
import { useFirstWorkspace } from '@/modules/workspace';
import { Badge } from '@/shared/components/Badge';
import { buttonVariants } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { PageHeader } from '@/shared/components/PageHeader';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { formatRelativeDate } from '@/shared/utils/format';
import { ARTIFACT_TYPE_LABELS } from '../domain/persona.domain';
import { useWorkspaceArtifacts } from '../hooks/use-artifacts';
import type { Artifact } from '../types/artifacts.types';

/** The Artifacts page: every persona (and, later, journey map and report) across projects. */
export function WorkspaceArtifacts() {
  const { workspace } = useFirstWorkspace();
  const artifacts = useWorkspaceArtifacts(workspace?.id);

  const byProject = new Map<string, Artifact[]>();
  for (const a of artifacts.data ?? [])
    byProject.set(a.projectId, [...(byProject.get(a.projectId) ?? []), a]);

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Artifacts"
        description="Personas and other design outputs, each built on the evidence in its project."
      />
      {artifacts.isLoading || !workspace ? (
        <div className="flex flex-col gap-2 p-5" role="status">
          <span className="sr-only">Loading artifacts</span>
          <Skeleton className="h-14 w-full rounded-card" />
          <Skeleton className="h-14 w-full rounded-card" />
        </div>
      ) : artifacts.isError ? (
        <NetworkError onRetry={() => artifacts.refetch()} />
      ) : byProject.size === 0 ? (
        <EmptyState
          illustration="no-research"
          title="No artifacts yet"
          description="Open a project and go to its Artifacts tab to draft a persona from your accepted insights."
          action={
            <Link href={ROUTES.projects} className={buttonVariants({ variant: 'secondary' })}>
              Go to projects
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-6 p-5">
          {[...byProject.entries()].map(([projectId, list]) => (
            <section key={projectId} aria-label={list[0]!.projectName ?? 'Project'}>
              <h2 className="mb-2 flex items-center gap-1.5 type-label text-fg-secondary">
                <Layers size={14} aria-hidden="true" />
                <Link
                  href={ROUTES.project(projectId, 'artifacts')}
                  className="rounded-xs hover:text-fg focus-ring"
                >
                  {list[0]!.projectName ?? 'Project'}
                </Link>
              </h2>
              <ul role="list" className="flex flex-col gap-2">
                {list.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={ROUTES.artifact(projectId, a.id)}
                      className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-4 transition-colors hover:bg-layer-hover focus-ring"
                    >
                      <UserRound
                        size={18}
                        className="shrink-0 text-fg-secondary"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate type-heading-sm text-fg">
                        {a.title}
                      </span>
                      <Badge tone="neutral">{ARTIFACT_TYPE_LABELS[a.type]}</Badge>
                      <span className="shrink-0 type-caption text-fg-secondary">
                        Updated {formatRelativeDate(a.updatedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
