'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarRange, FilePlus2, FlaskConical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useProject } from '@/modules/projects';
import { StudyPlanner } from '@/modules/planner';
import { ScreenerPanel, useMarkBooked } from '@/modules/recruitment';
import { SessionScheduler } from '@/modules/scheduling';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { IconButton } from '@/shared/components/IconButton';
import { PropertyGroup, PropertyPanel, PropertyRow } from '@/shared/components/PropertyPanel';
import { PageActions } from '@/modules/shell';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { STUDY_METHOD_LABELS, STUDY_STATUS_META } from '../domain/research.domain';
import {
  useDeleteStudy,
  useParticipants,
  useSources,
  useStudies,
  useStudy,
} from '../hooks/use-research';
import { AddSourceDialog } from './AddSourceDialog';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { SourceList } from './SourceList';
import { StudyFormDialog } from './StudyFormDialog';
import { studyDateRange } from './StudyList';
import { formatRelativeDate } from '@/shared/utils/format';

interface StudyDetailProps {
  projectId: string;
  studyId: string;
}

export function StudyDetail({ projectId, studyId }: StudyDetailProps) {
  const router = useRouter();
  const { data: project } = useProject(projectId);
  const study = useStudy(projectId, studyId);
  const studies = useStudies(projectId);
  const sources = useSources(projectId, studyId);
  const participants = useParticipants(projectId);
  const deleteStudy = useDeleteStudy(projectId);
  const markBooked = useMarkBooked(projectId, studyId);

  const [planInfo, setPlanInfo] = useState<{ plan: string; guide: string | null } | null>(null);
  const [isEditing, setEditing] = useState(false);
  const [isAdding, setAdding] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const [prefill, setPrefill] = useState<{ key: string; name: string; email: string } | null>(null);

  if (study.isLoading) {
    return (
      <div className="px-6 py-8 lg:px-12" role="status" aria-live="polite">
        <span className="sr-only">Loading study</span>
        <Skeleton className="mb-3 h-7 w-64" />
        <Skeleton className="mb-8 h-4 w-96" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }
  if (study.isError) return <NetworkError onRetry={() => study.refetch()} />;
  if (!study.data || study.data.projectId !== projectId) {
    return (
      <NotFound
        resource="Study"
        action={
          <Link
            href={ROUTES.project(projectId)}
            className={buttonVariants({ variant: 'secondary' })}
          >
            Back to project
          </Link>
        }
      />
    );
  }

  const s = study.data;
  const readOnly = project?.status === 'archived';
  const status = STUDY_STATUS_META[s.status];
  const range = studyDateRange(s);
  const sourceList = sources.data ?? [];

  const addButton = !readOnly && (
    <Button size="sm" leadingIcon={FilePlus2} onClick={() => setAdding(true)}>
      Add source
    </Button>
  );

  const statusBadge = (
    <Badge tone={status.tone} dot>
      {status.label}
    </Badge>
  );
  const methods =
    s.methods.length > 0 ? (
      s.methods.map((m) => <Badge key={m}>{STUDY_METHOD_LABELS[m]}</Badge>)
    ) : (
      <span className="text-fg-secondary">Not set</span>
    );

  return (
    <>
      {!readOnly && (
        <PageActions>
          <IconButton icon={Pencil} label="Edit study" size="sm" onClick={() => setEditing(true)} />
          <IconButton
            icon={Trash2}
            label="Delete study"
            size="sm"
            onClick={() => setDeleting(true)}
          />
        </PageActions>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 px-6 py-8 lg:px-12">
          <div className="mx-auto flex max-w-3xl flex-col gap-8">
            <div className="flex flex-col gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs text-fg-secondary">
                <FlaskConical size={13} aria-hidden="true" />
                Study
              </p>
              <h1 className="type-heading-lg text-fg">{s.title}</h1>
              {s.goal && <p className="type-body text-fg-secondary">{s.goal}</p>}
              <div className="mt-1 flex flex-wrap items-center gap-2" data-testid="study-chips">
                {planInfo && <SummaryChip label="Plan" value={planInfo.plan} />}
                {planInfo?.guide && <SummaryChip label="Guide" value={planInfo.guide} />}
                <SummaryChip label="Brief" value={s.useProjectBrief ? 'Used' : 'Not used'} />
              </div>
              {/* Key properties inline, for screens without the side panel */}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] xl:hidden">
                {statusBadge}
                {methods}
                {range && (
                  <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                    <CalendarRange size={14} aria-hidden="true" />
                    {range}
                  </span>
                )}
              </div>
            </div>

            <section aria-labelledby="study-questions" className="flex flex-col gap-2">
              <h2 id="study-questions" className="text-[13px] font-medium text-fg">
                Research questions
              </h2>
              {s.researchQuestions.length > 0 ? (
                <ol className="flex list-decimal flex-col gap-1.5 pl-5 type-body text-fg marker:text-fg-secondary">
                  {s.researchQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ol>
              ) : (
                <p className="type-body-sm text-fg-secondary">
                  No questions yet.{' '}
                  {readOnly ? '' : 'Edit the study to add the questions it should answer.'}
                </p>
              )}
            </section>

            <section aria-labelledby="study-sources" className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h2 id="study-sources" className="text-[13px] font-medium text-fg">
                  Sources
                  <span className="ml-2 font-mono text-xs font-normal text-fg-secondary">
                    {sources.data ? sourceList.length : ''}
                  </span>
                </h2>
                {!readOnly && sourceList.length > 0 && (
                  <IconButton
                    icon={Plus}
                    label="Add source"
                    size="sm"
                    onClick={() => setAdding(true)}
                  />
                )}
              </div>
              <div className="overflow-hidden rounded-control border border-border bg-canvas/40 [&_li:last-child]:border-b-0">
                {sources.isLoading ? (
                  <div className="p-3" role="status">
                    <span className="sr-only">Loading sources</span>
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : sources.isError ? (
                  <NetworkError onRetry={() => sources.refetch()} />
                ) : sourceList.length === 0 ? (
                  <EmptyState
                    illustration="no-files"
                    title="Add the first source"
                    description="Paste an interview transcript or upload notes and documents. Each source keeps its original text, so every finding can trace back to it."
                    action={addButton || undefined}
                  />
                ) : (
                  <SourceList
                    sources={sourceList}
                    participants={participants.data ?? []}
                    readOnly={readOnly}
                  />
                )}
              </div>
            </section>

            <StudyPlanner
              projectId={projectId}
              study={s}
              readOnly={readOnly}
              onSummary={setPlanInfo}
            />

            <ScreenerPanel
              projectId={projectId}
              studyId={s.id}
              studyTitle={s.title}
              readOnly={readOnly}
              onSchedule={(a) =>
                setPrefill({ key: `${a.id}:${Date.now()}`, name: a.name, email: a.email })
              }
            />

            <SessionScheduler
              projectId={projectId}
              study={s}
              readOnly={readOnly}
              prefill={prefill}
              onScheduled={(email) => markBooked.mutate(email)}
            />
          </div>
        </div>

        <PropertyPanel label="Study properties">
          <PropertyGroup title="Properties">
            <PropertyRow label="Status">{statusBadge}</PropertyRow>
            <PropertyRow label="Methods">{methods}</PropertyRow>
            <PropertyRow label="Timeline">
              {range ?? <span className="text-fg-secondary">Not set</span>}
            </PropertyRow>
            <PropertyRow label="Sources">{sources.data ? sourceList.length : '–'}</PropertyRow>
          </PropertyGroup>
          {project && (
            <PropertyGroup title="Project">
              <PropertyRow label="Project">
                <Link
                  href={ROUTES.project(projectId)}
                  className="truncate rounded-xs text-fg focus-ring hover:text-accent-text"
                >
                  {project.name}
                </Link>
              </PropertyRow>
              <PropertyRow label="Updated">{formatRelativeDate(s.updatedAt)}</PropertyRow>
            </PropertyGroup>
          )}
        </PropertyPanel>
      </div>

      <StudyFormDialog
        projectId={projectId}
        study={s}
        open={isEditing}
        onClose={() => setEditing(false)}
      />
      <AddSourceDialog
        projectId={projectId}
        studyId={s.id}
        studies={studies.data ?? [s]}
        participants={participants.data ?? []}
        open={isAdding}
        onClose={() => setAdding(false)}
      />
      <ConfirmDeleteDialog
        open={isDeleting}
        title={`Delete “${s.title}”?`}
        description={
          sourceList.length === 0
            ? "This study has no sources. You can't undo this."
            : `This also deletes its ${sourceList.length === 1 ? 'source' : `${sourceList.length} sources`}, their uploaded files and any evidence from them. You can't undo this.`
        }
        confirmLabel="Delete study"
        isPending={deleteStudy.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          try {
            await deleteStudy.mutateAsync(s.id);
            router.push(ROUTES.project(projectId, 'studies'));
          } catch {
            // The mutation shows the error.
          }
        }}
      />
    </>
  );
}

function SummaryChip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs">
      <span className="text-fg-secondary">{label}</span>
      <span className="text-fg">{value}</span>
    </span>
  );
}
