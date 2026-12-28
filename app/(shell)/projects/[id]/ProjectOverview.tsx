'use client';

import { CalendarDays, FileText, FlaskConical, FolderKanban, Plus } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Skeleton } from '@/shared/components/Skeleton';
import type { Project } from '@/modules/projects';
import { useInsights, useObservations, useThemes } from '@/modules/knowledge';
import { useParticipants, useSources, useStudies } from '@/modules/research';
import { Badge } from '@/shared/components/Badge';
import {
  PropertyGroup,
  PropertyPanel,
  PropertyRow,
  PropertyStat,
} from '@/shared/components/PropertyPanel';
import { formatDate, formatRelativeDate } from '@/shared/utils/format';
import { ROUTES } from '@/shared/constants/routes';
import Link from 'next/link';
import { BriefPanel } from '@/modules/brief';

const day = (d: string) => formatDate(d, { month: 'short', day: 'numeric', year: 'numeric' });

/** Project Overview tab: what the project is for, where it stands, and its properties. */
export function ProjectOverview({
  project,
  onNewStudy,
}: {
  project: Project;
  /** Opens the new-study dialog; missing when the project is read-only. */
  onNewStudy?: () => void;
}) {
  const studies = useStudies(project.id);
  const sources = useSources(project.id);
  const participants = useParticipants(project.id);
  const observations = useObservations(project.id);
  const themes = useThemes(project.id);
  const insights = useInsights(project.id);
  const isArchived = project.status === 'archived';

  const count = (n: number | undefined) => (n === undefined ? '–' : n);
  const accepted = (list: { validationStatus: string }[] | undefined) =>
    list?.filter((x) => x.validationStatus === 'accepted').length;

  const status = isArchived ? (
    <Badge>Archived</Badge>
  ) : (
    <Badge tone="success" dot>
      Active
    </Badge>
  );

  const recentStudies = (studies.data ?? []).slice(0, 5);
  const recentSources = [...(sources.data ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-w-0 flex-1 px-6 py-8 lg:px-12">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-control border border-border bg-surface-raised text-fg-secondary"
            >
              <FolderKanban size={18} />
            </span>
            <h1 className="type-heading-lg text-fg">{project.name}</h1>
            {project.description && (
              <p className="type-body text-fg-secondary">{project.description}</p>
            )}
            {/* Key properties inline, for screens without the side panel */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-fg-secondary">
              {status}
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} aria-hidden="true" />
                Created {day(project.createdAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FlaskConical size={14} aria-hidden="true" />
                {count(studies.data?.length)} studies
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileText size={14} aria-hidden="true" />
                {count(sources.data?.length)} sources
              </span>
            </div>
          </div>

          <section aria-labelledby="overview-studies" className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 id="overview-studies" className="text-[13px] font-medium text-fg">
                Studies
              </h2>
              <div className="flex items-center gap-3">
                {recentStudies.length > 0 && onNewStudy && (
                  <Button size="sm" variant="ghost" leadingIcon={Plus} onClick={onNewStudy}>
                    New study
                  </Button>
                )}
                {recentStudies.length > 0 && (
                  <Link
                    href={ROUTES.project(project.id, 'studies')}
                    className="rounded-xs text-xs text-fg-secondary focus-ring hover:text-fg"
                  >
                    See all
                  </Link>
                )}
              </div>
            </div>
            {studies.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : recentStudies.length === 0 ? (
              <div className="rounded-control border border-dashed border-border">
                <EmptyState
                  size="compact"
                  icon={FlaskConical}
                  title="Start with a study"
                  description="Describe what you want to learn: the goal, the questions and how you'll find out. Then add interviews, notes and documents to it."
                  action={
                    onNewStudy && (
                      <Button size="sm" leadingIcon={Plus} onClick={onNewStudy}>
                        New study
                      </Button>
                    )
                  }
                />
              </div>
            ) : (
              <ul
                role="list"
                className="overflow-hidden rounded-control border border-border bg-canvas/40"
              >
                {recentStudies.map((study) => (
                  <li key={study.id} className="border-b border-border last:border-b-0">
                    <Link
                      href={ROUTES.study(project.id, study.id)}
                      className="flex h-10 items-center gap-3 px-3 text-[13px] transition-colors hover:bg-layer-hover focus-ring-inset"
                    >
                      <FlaskConical
                        size={14}
                        aria-hidden="true"
                        className="shrink-0 text-fg-secondary"
                      />
                      <span className="truncate font-medium text-fg">{study.title}</span>
                      <span className="ml-auto shrink-0 text-xs text-fg-secondary">
                        {formatRelativeDate(study.updatedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="overview-sources" className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 id="overview-sources" className="text-[13px] font-medium text-fg">
                Recent sources
              </h2>
              {recentSources.length > 0 && (
                <Link
                  href={ROUTES.project(project.id, 'sources')}
                  className="rounded-xs text-xs text-fg-secondary focus-ring hover:text-fg"
                >
                  See all
                </Link>
              )}
            </div>
            {sources.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : recentSources.length === 0 ? (
              <p className="rounded-control border border-dashed border-border px-3 py-4 text-[13px] text-fg-secondary">
                No sources yet. Open a study to add the first interview, note or document.
              </p>
            ) : (
              <ul
                role="list"
                className="overflow-hidden rounded-control border border-border bg-canvas/40"
              >
                {recentSources.map((source) => (
                  <li key={source.id} className="border-b border-border last:border-b-0">
                    <Link
                      href={ROUTES.source(project.id, source.id)}
                      className="flex h-10 items-center gap-3 px-3 text-[13px] transition-colors hover:bg-layer-hover focus-ring-inset"
                    >
                      <FileText
                        size={14}
                        aria-hidden="true"
                        className="shrink-0 text-fg-secondary"
                      />
                      <span className="truncate font-medium text-fg">{source.title}</span>
                      <span className="ml-auto shrink-0 text-xs text-fg-secondary">
                        {formatRelativeDate(source.createdAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <BriefPanel projectId={project.id} readOnly={isArchived} collapsible />
        </div>
      </div>

      <PropertyPanel label="Project properties">
        <PropertyGroup title="Properties">
          <PropertyRow label="Status">{status}</PropertyRow>
          <PropertyRow label="Created">{day(project.createdAt)}</PropertyRow>
          <PropertyRow label="Updated">{formatRelativeDate(project.updatedAt)}</PropertyRow>
        </PropertyGroup>
        <PropertyGroup title="Research">
          <div className="grid grid-cols-2 gap-x-4">
            <PropertyStat label="Studies" value={count(studies.data?.length)} />
            <PropertyStat label="Sources" value={count(sources.data?.length)} />
            <PropertyStat label="Participants" value={count(participants.data?.length)} />
            <PropertyStat label="Observations" value={count(observations.data?.length)} />
          </div>
        </PropertyGroup>
        <PropertyGroup title="Synthesis">
          <PropertyRow label="Themes">{count(accepted(themes.data))} accepted</PropertyRow>
          <PropertyRow label="Insights">{count(accepted(insights.data))} accepted</PropertyRow>
        </PropertyGroup>
      </PropertyPanel>
    </div>
  );
}
