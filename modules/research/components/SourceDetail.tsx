'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Lock, Pencil, Trash2 } from '@/shared/icons';
import { useProject } from '@/modules/projects';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { Notification } from '@/shared/components/Notification';
import { IconButton } from '@/shared/components/IconButton';
import { PageActions } from '@/modules/shell';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { formatDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import {
  aiHeldBackByConsent,
  CONSENT_META,
  countWords,
  formatBytes,
  formatDay,
  SOURCE_STATUS_META,
  SOURCE_TYPE_LABELS,
} from '../domain/research.domain';
import { SourceWorkspace } from '@/modules/knowledge';
import {
  useDeleteSource,
  useExtractSource,
  useParticipants,
  useSource,
  useStudy,
} from '../hooks/use-research';
import { AIConsentNotice } from './AIConsentNotice';
import { ExtractionStatus } from './ExtractionStatus';
import { researchService } from '../services/research.service';
import type { ConsentStatus } from '../types/research.types';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { EditSourceDialog } from './EditSourceDialog';
import { ResearcherNotes } from './ResearcherNotes';
import { SurveyResponses } from '../survey/SurveyResponses';

interface SourceDetailProps {
  projectId: string;
  sourceId: string;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="type-caption text-fg-secondary">{label}</dt>
      <dd className="mt-0.5 text-sm text-fg">{children}</dd>
    </div>
  );
}

/** A label and value on one line, for the details under the title. */
function InlineDetail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className="text-fg-secondary">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </div>
  );
}

function AIConsentGate({
  projectId,
  studyId,
  participant,
  studyIncludesLimited,
  readOnly,
}: {
  projectId: string;
  studyId: string;
  participant: { id: string; label: string; consentStatus: ConsentStatus };
  studyIncludesLimited: boolean | undefined;
  readOnly: boolean;
}) {
  // Wait for the study so the notice never flashes for a study that already allows it.
  if (studyIncludesLimited === undefined) return null;
  const reason = aiHeldBackByConsent(participant.consentStatus, studyIncludesLimited);
  if (!reason) return null;
  return (
    <AIConsentNotice
      projectId={projectId}
      studyId={studyId}
      participantId={participant.id}
      participantLabel={participant.label}
      reason={reason}
      readOnly={readOnly}
    />
  );
}

export function SourceDetail({ projectId, sourceId }: SourceDetailProps) {
  const router = useRouter();
  const { data: project } = useProject(projectId);
  const source = useSource(projectId, sourceId);
  const study = useStudy(projectId, source.data?.studyId);
  const participants = useParticipants(projectId);
  const deleteSource = useDeleteSource(projectId);
  const extract = useExtractSource(projectId);
  const [isEditing, setEditing] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const [isDownloading, setDownloading] = useState(false);

  if (source.isLoading) {
    return (
      <div className="px-6 py-6" role="status" aria-live="polite">
        <span className="sr-only">Loading source</span>
        <Skeleton className="mb-3 h-7 w-64" />
        <Skeleton className="mb-8 h-4 w-96" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  }
  if (source.isError) return <NetworkError onRetry={() => source.refetch()} />;
  if (!source.data || source.data.projectId !== projectId) {
    return (
      <NotFound
        resource="Source"
        action={
          <Link
            href={ROUTES.project(projectId, 'sources')}
            className={buttonVariants({ variant: 'secondary' })}
          >
            Back to sources
          </Link>
        }
      />
    );
  }

  const src = source.data;
  const readOnly = project?.status === 'archived';
  const status = SOURCE_STATUS_META[src.status];
  const participant = participants.data?.find((p) => p.id === src.participantId);
  const words = countWords(src.contentText);
  const consentReason =
    participant && study.data
      ? aiHeldBackByConsent(participant.consentStatus, study.data.aiIncludeLimitedConsent)
      : null;
  const consentHold =
    participant && consentReason
      ? {
          label: participant.label,
          reason: consentReason,
          changeHref: ROUTES.participant(projectId, participant.id),
        }
      : undefined;

  const download = async () => {
    if (!src.storagePath) return;
    setDownloading(true);
    try {
      window.location.assign(await researchService().sourceDownloadUrl(src.storagePath));
    } catch (error) {
      toast.error('Could not download the file. Please try again.', error);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageActions>
        {src.storagePath && (
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={Download}
            onClick={download}
            isLoading={isDownloading}
            loadingText="Preparing…"
          >
            Original file
          </Button>
        )}
        {!readOnly && (
          <>
            <IconButton
              icon={Pencil}
              label="Edit source details"
              size="sm"
              onClick={() => setEditing(true)}
            />
            <IconButton
              icon={Trash2}
              label="Delete source"
              size="sm"
              onClick={() => setDeleting(true)}
            />
          </>
        )}
      </PageActions>

      <div className="flex flex-col gap-2 border-b border-border px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-secondary">{SOURCE_TYPE_LABELS[src.sourceType]}</span>
          <Badge tone={status.tone} dot>
            {status.label}
          </Badge>
          {src.isSensitive && (
            <Badge tone="warning">
              <Lock size={10} aria-hidden="true" />
              Sensitive
            </Badge>
          )}
        </div>
        <h1 className="type-heading-md text-fg">{src.title}</h1>
        {src.contentText && src.status === 'ready' && (
          <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            <InlineDetail label="Study">
              {study.data ? (
                <Link
                  href={ROUTES.study(projectId, study.data.id)}
                  className="rounded-xs text-fg focus-ring hover:text-accent-text"
                >
                  {study.data.title}
                </Link>
              ) : (
                '…'
              )}
            </InlineDetail>
            <InlineDetail label="Participant">
              {participant ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono">{participant.label}</span>
                  <Badge tone={CONSENT_META[participant.consentStatus].tone} dot>
                    {CONSENT_META[participant.consentStatus].label}
                  </Badge>
                </span>
              ) : (
                <span className="text-fg-secondary">None</span>
              )}
            </InlineDetail>
            <InlineDetail label="Conducted">
              {src.conductedAt ? (
                formatDay(src.conductedAt)
              ) : (
                <span className="text-fg-secondary">Not set</span>
              )}
            </InlineDetail>
            <InlineDetail label="Added">
              {formatDate(src.createdAt)} ·{' '}
              {src.inputMethod === 'paste'
                ? 'Pasted'
                : src.inputMethod === 'import'
                  ? 'Imported'
                  : 'Uploaded'}
            </InlineDetail>
            {src.originalFilename && (
              <InlineDetail label="File">
                <span className="break-all">{src.originalFilename}</span>
                <span className="text-fg-secondary"> · {formatBytes(src.sizeBytes)}</span>
              </InlineDetail>
            )}
          </dl>
        )}
      </div>

      {participant?.consentStatus === 'withdrawn' && (
        <Notification
          tone="danger"
          title={`${participant.label} withdrew consent`}
          className="m-4 mb-0"
        >
          Keep this source out of analysis. You can delete {participant.label} with all their data
          from the project’s Participants tab.
        </Notification>
      )}

      {participant &&
        src.contentText &&
        src.status === 'ready' &&
        src.sourceType !== 'survey_response' && (
          <AIConsentGate
            projectId={projectId}
            studyId={src.studyId}
            participant={participant}
            studyIncludesLimited={study.data?.aiIncludeLimitedConsent}
            readOnly={readOnly}
          />
        )}

      {src.sourceType === 'survey_response' && src.inputMethod === 'import' && (
        <SurveyResponses projectId={projectId} sourceId={src.id} />
      )}

      {src.contentText && src.status === 'ready' && src.sourceType !== 'survey_response' && (
        <ResearcherNotes source={src} readOnly={readOnly} />
      )}

      {src.contentText && src.status === 'ready' ? (
        <Suspense>
          <SourceWorkspace
            source={{ ...src, contentText: src.contentText }}
            participants={participants.data ?? []}
            readOnly={readOnly}
            consentHold={consentHold}
            headerMeta={
              <span className="type-caption text-fg-secondary">
                {words.toLocaleString('en-US')} words
              </span>
            }
          />
        </Suspense>
      ) : (
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="border-border p-6 lg:border-r">
            <ExtractionStatus
              status={src.status}
              errorMessage={src.errorMessage}
              isDocument={!src.contentText}
              readOnly={readOnly}
              isPending={extract.isPending}
              onExtract={() => extract.mutate(src.id)}
            />
          </section>
          <aside aria-label="Source details" className="flex flex-col gap-4 p-3">
            <dl className="flex flex-col gap-3 rounded-control border border-border bg-canvas/40 p-3">
              <Detail label="Study">
                {study.data ? (
                  <Link
                    href={ROUTES.study(projectId, study.data.id)}
                    className="text-accent-text hover:underline focus-ring rounded-xs"
                  >
                    {study.data.title}
                  </Link>
                ) : (
                  '…'
                )}
              </Detail>
              <Detail label="Participant">
                {participant ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono">{participant.label}</span>
                    <Badge tone={CONSENT_META[participant.consentStatus].tone} dot>
                      {CONSENT_META[participant.consentStatus].label}
                    </Badge>
                  </span>
                ) : (
                  <span className="text-fg-secondary">None</span>
                )}
              </Detail>
              <Detail label="Date conducted">
                {src.conductedAt ? (
                  formatDay(src.conductedAt)
                ) : (
                  <span className="text-fg-secondary">Not set</span>
                )}
              </Detail>
              <Detail label="Added">
                {formatDate(src.createdAt)} ·{' '}
                {src.inputMethod === 'paste'
                  ? 'Pasted'
                  : src.inputMethod === 'import'
                    ? 'Imported'
                    : 'Uploaded'}
              </Detail>
              {src.originalFilename && (
                <Detail label="File">
                  <span className="break-all">{src.originalFilename}</span>
                  <span className="text-fg-secondary"> · {formatBytes(src.sizeBytes)}</span>
                </Detail>
              )}
            </dl>
            <p className="px-1 type-caption text-fg-secondary">
              Source text is original research and can’t be edited, so evidence taken from it always
              matches what was said.
            </p>
          </aside>
        </div>
      )}

      {!readOnly && (
        <EditSourceDialog
          source={src}
          participants={participants.data ?? []}
          open={isEditing}
          onClose={() => setEditing(false)}
        />
      )}
      <ConfirmDeleteDialog
        open={isDeleting}
        title={`Delete “${src.title}”?`}
        description={`This deletes the source${src.storagePath ? ', its uploaded file' : ''} and any evidence taken from it. You can't undo this.`}
        confirmLabel="Delete source"
        isPending={deleteSource.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          try {
            await deleteSource.mutateAsync(src.id);
            router.push(
              study.data
                ? ROUTES.study(projectId, study.data.id)
                : ROUTES.project(projectId, 'sources'),
            );
          } catch {
            // The mutation shows the error.
          }
        }}
      />
    </div>
  );
}
