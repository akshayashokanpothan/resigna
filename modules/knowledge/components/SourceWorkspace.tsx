'use client';

import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCurrentUser } from '@/modules/auth';
import { useFirstWorkspace, useTeam } from '@/modules/workspace';
import { Button } from '@/shared/components/Button';
import { Tabs } from '@/shared/components/Tabs';
import { Skeleton } from '@/shared/components/Skeleton';
import { toast } from '@/shared/utils/toast';
import { ConfirmDeleteDialog as ConfirmDialog } from '@/shared/components/ConfirmDeleteDialog';
import {
  useCreateEvidence,
  useCreateObservation,
  sourceRunKey,
  useDeleteEvidence,
  useObservations,
  usePiiFlags,
  useReviewSuggestions,
  useSegments,
  useSourceEvidence,
  useSourceSuggestions,
  useSpeakers,
} from '../hooks/use-knowledge';
import {
  describeKept,
  sourceNextStep,
  stripSpeakerLabel,
  summariseSource,
} from '../domain/knowledge.domain';
import type { Evidence, Observation } from '../types/knowledge.types';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import { SourceNextStep } from './SourceNextStep';
import { AIActionBar } from './AIActionBar';
import { AISuggestionsPanel } from './AISuggestionsPanel';
import { createOffsetMap } from '@/shared/utils/text-offsets';
import { EvidencePanel } from './EvidencePanel';
import { ObservationDialog } from './ObservationDialog';
import { SourceReader, type TextSelection } from './SourceReader';
import { SpeakerPanel } from './SpeakerPanel';
import { useFillHeight } from '@/shared/hooks/use-fill-height';
import { useStoredWidth } from '@/shared/hooks/use-stored-width';
import { PanelResizer } from './PanelResizer';
import { HistoryPanel } from '../history/HistoryPanel';
import { useDailyCheckpoint } from '../history/use-history';

import type { ConsentHold } from './AISuggestionsPanel';

interface SourceWorkspaceProps {
  source: {
    id: string;
    projectId: string;
    studyId: string;
    participantId: string | null;
    contentText: string;
    sourceType: string;
  };
  participants: { id: string; label: string }[];
  readOnly?: boolean;
  /** Set when the participant's consent keeps AI from reading this source. */
  consentHold?: ConsentHold;
  /** Extra source details, shown under the side panel's tabs. */
  details?: React.ReactNode;
  /** Shown above the text, e.g. the word count. */
  headerMeta?: React.ReactNode;
  /** Reads the source again to find speakers and sections (sources added before Phase 3). */
  onReprocess?: () => void;
  isReprocessing?: boolean;
}

/** Reading a source and organising it: evidence, observations, tags and speakers. */
export function SourceWorkspace({
  source,
  participants,
  readOnly = false,
  consentHold,
  details,
  headerMeta,
  onReprocess,
  isReprocessing = false,
}: SourceWorkspaceProps) {
  const { user } = useCurrentUser();
  const { workspace } = useFirstWorkspace();
  const teamQuery = useTeam(workspace?.id, false);
  const team = useMemo(
    () =>
      (teamQuery.data?.members ?? [])
        .filter((m) => m.role !== 'viewer')
        .map((m) => ({ userId: m.userId, name: m.name, email: m.email })),
    [teamQuery.data],
  );
  const searchParams = useSearchParams();
  const projectId = source.projectId;
  const segments = useSegments(projectId, source.id);
  const speakers = useSpeakers(projectId, source.id);
  const evidence = useSourceEvidence(projectId, source.id);
  const observations = useObservations(projectId);
  const createEvidence = useCreateEvidence(projectId);
  const createObservation = useCreateObservation(projectId);
  const deleteEvidence = useDeleteEvidence(projectId, source.id);
  const suggestions = useSourceSuggestions(projectId, source.id);
  const piiFlags = usePiiFlags(projectId, source.id);
  const review = useReviewSuggestions(projectId, user?.id);
  useDailyCheckpoint(projectId, source.id, !readOnly);
  const [editingSuggestion, setEditingSuggestion] = useState<Observation | null>(null);

  const [pickedTab, setTab] = useState<string | null>(null);
  // Asks the suggestions list to show the kind that was just requested (observations, tags…).
  const [filterRequest, setFilterRequest] = useState<{
    kind: 'evidence' | 'observations' | 'tags' | null;
    n: number;
  }>({ kind: null, n: 0 });
  const [focused, setFocused] = useState<string | null>(searchParams.get('evidence'));
  const [observationFor, setObservationFor] = useState<
    | { kind: 'selection'; selection: TextSelection }
    | { kind: 'evidence'; evidence: Evidence }
    | null
  >(null);
  const [deleting, setDeleting] = useState<Evidence | null>(null);

  const participantLabels = useMemo(
    () => new Map(participants.map((p) => [p.id, p.label])),
    [participants],
  );
  const text = source.contentText;

  // Research is what a person accepted; AI suggestions wait in their own tab; dismissed ones are hidden.
  const accepted = useMemo(
    () => (evidence.data ?? []).filter((e) => e.validationStatus === 'accepted'),
    [evidence.data],
  );
  const suggestedEvidence = useMemo(() => suggestions.data?.evidence ?? [], [suggestions.data]);
  const suggestedIds = useMemo(
    () => new Set(suggestedEvidence.map((e) => e.id)),
    [suggestedEvidence],
  );
  const shown = useMemo(() => [...accepted, ...suggestedEvidence], [accepted, suggestedEvidence]);
  const suggestionCount = suggestions.data
    ? suggestions.data.evidence.length +
      suggestions.data.observations.length +
      suggestions.data.tags.length +
      suggestions.data.personalData.length
    : undefined;

  // Until someone picks a tab, open on the review list when suggestions are waiting.
  const tab = pickedTab ?? (suggestionCount && !searchParams.get('evidence') ? 'ai' : 'evidence');

  const focusEvidence = (id: string | null) => {
    setFocused(id);
    if (!id) return;
    const isSuggestion = suggestedIds.has(id);
    setTab(isSuggestion ? 'ai' : 'evidence');
    requestAnimationFrame(() =>
      document
        .getElementById(isSuggestion ? `suggestion-${id}` : `evidence-${id}`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
  };

  /** Who said it: the speaker's linked participant, else the source's participant. */
  const attribution = (selection: TextSelection) => {
    const speaker = selection.segment?.speaker ?? null;
    const mapped = speakers.data?.find((s) => s.speaker === speaker);
    if (mapped?.isResearcher) return { speaker, participantId: null };
    return { speaker, participantId: mapped?.participantId ?? source.participantId };
  };

  /** A selection that starts at a turn's "P04: " label quotes the words, not the label. */
  const quoteOf = (selection: TextSelection): TextSelection => {
    const map = createOffsetMap(text);
    const start16 = map.toUtf16(selection.startOffset);
    const trimmed16 = stripSpeakerLabel(text, start16, selection.segment?.speaker ?? null);
    if (trimmed16 === start16) return selection;
    const end16 = map.toUtf16(selection.endOffset);
    if (trimmed16 >= end16) return selection;
    return {
      ...selection,
      startOffset: map.toCodePoint(trimmed16),
      content: text.slice(trimmed16, end16),
    };
  };

  const saveEvidence = async (raw: TextSelection): Promise<Evidence | null> => {
    if (!user) {
      toast.error('Your session is still loading. Please try again in a moment.');
      return null;
    }
    const selection = quoteOf(raw);
    const who = attribution(selection);
    const existing = evidence.data?.find(
      (e) =>
        e.startOffset === selection.startOffset &&
        e.endOffset === selection.endOffset &&
        e.validationStatus !== 'rejected',
    );
    if (existing) {
      // Selecting an AI suggestion's exact words accepts it.
      if (existing.validationStatus === 'suggested') {
        await review.evidence.mutateAsync({ ids: [existing.id], accept: true });
      }
      setFocused(existing.id);
      setTab('evidence');
      return existing;
    }
    const saved = await createEvidence.mutateAsync({
      projectId,
      sourceId: source.id,
      createdBy: user.id,
      content: selection.content,
      startOffset: selection.startOffset,
      endOffset: selection.endOffset,
      startMs: selection.segment?.startMs ?? null,
      speaker: who.speaker,
      participantId: who.participantId,
      evidenceType: source.sourceType === 'survey_response' ? 'response' : 'quote',
    });
    setFocused(saved.id);
    setTab('evidence');
    return saved;
  };

  const isLoading = segments.isLoading || evidence.isLoading;
  // Panels reach the bottom of the window on any screen (E2E issue #2).
  const evidenceFill = useFillHeight({ bottomGap: 28 });
  const aiFill = useFillHeight({ bottomGap: 28 });
  const totalEvidence = accepted.length;
  const keptSummary = summariseSource(accepted, observations.data ?? []);
  const kept = describeKept(keptSummary);
  const nextStep = sourceNextStep(keptSummary, suggestionCount ?? 0);

  // The side panel's width: 360 px (420 on wide screens) until the person drags it.
  const [panelWidth, setPanelWidth] = useStoredWidth('resigna.source-panel-width', 340, 760);
  const asideRef = useRef<HTMLElement>(null);

  return (
    <div
      className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_var(--panel-w,360px)] 2xl:grid-cols-[minmax(0,1fr)_var(--panel-w,420px)]"
      style={panelWidth ? ({ '--panel-w': `${panelWidth}px` } as React.CSSProperties) : undefined}
    >
      <section
        aria-labelledby="source-text-heading"
        className="relative min-w-0 border-border lg:border-r"
      >
        <PanelResizer
          min={340}
          max={760}
          width={() => asideRef.current?.getBoundingClientRect().width ?? 360}
          onResize={(w, save) => setPanelWidth(w, save)}
          onReset={() => setPanelWidth(null)}
        />
        <div className="flex h-10 items-center justify-between border-b border-border px-5">
          <h2 id="source-text-heading" className="text-xs font-medium text-fg-secondary">
            Source text
          </h2>
          {headerMeta}
        </div>
        {isLoading ? (
          <div className="flex flex-col gap-3 p-5" role="status">
            <span className="sr-only">Loading source text</span>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : (
          <>
            {!readOnly && (
              <AIActionBar
                evidenceCount={accepted.length}
                projectId={projectId}
                sourceId={source.id}
                onRan={(kind) => {
                  setTab('ai');
                  setFilterRequest((r) => ({ kind, n: r.n + 1 }));
                }}
              />
            )}
            {!readOnly &&
              onReprocess &&
              segments.data?.length === 0 &&
              evidence.data?.length === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-raised px-5 py-2.5 type-caption text-fg-secondary">
                  <span>This source was added before Resigna found speakers and sections.</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={onReprocess}
                    isLoading={isReprocessing}
                    loadingText="Reading…"
                  >
                    Find speakers and sections
                  </Button>
                </div>
              )}
            <SourceReader
              text={text}
              segments={segments.data ?? []}
              evidence={shown}
              piiFlags={piiFlags.data ?? []}
              onFocusPii={(id) => {
                setFocused(`pii:${id}`);
                setTab('ai');
                requestAnimationFrame(() =>
                  document.getElementById(`pii-${id}`)?.scrollIntoView({ block: 'nearest' }),
                );
              }}
              onFlagPii={(sel) =>
                review.flag.mutate({
                  sourceId: source.id,
                  content: sel.content,
                  startOffset: sel.startOffset,
                  endOffset: sel.endOffset,
                  category: 'other',
                })
              }
              speakers={speakers.data ?? []}
              participantLabels={participantLabels}
              readOnly={readOnly}
              focusedEvidenceId={focused}
              onFocusEvidence={focusEvidence}
              onSaveEvidence={(s) => void saveEvidence(s).catch(() => undefined)}
              onAddObservation={(s) => setObservationFor({ kind: 'selection', selection: s })}
            />
          </>
        )}
      </section>

      <aside
        ref={asideRef}
        aria-label="Organise this source"
        className="flex min-w-0 flex-col gap-4 self-start pt-3 max-lg:border-t max-lg:border-border lg:sticky lg:top-0"
      >
        {kept && (
          <p className="px-4 type-caption text-fg-secondary" data-testid="source-kept">
            <span className="text-fg">You’ve kept</span> {kept}
            {suggestionCount ? ` · ${suggestionCount} waiting for review` : ''}
          </p>
        )}
        {!readOnly && text && (
          <SourceNextStep
            step={nextStep}
            projectId={projectId}
            studyId={source.studyId}
            onReview={() => setTab('ai')}
            onShowEvidence={() => setTab('evidence')}
          />
        )}
        <Tabs
          label="Source panels"
          variant="pill"
          listClassName="px-3"
          value={tab}
          onValueChange={setTab}
          items={[
            { id: 'evidence', label: 'Evidence', count: totalEvidence },
            { id: 'ai', label: 'Suggestions', count: suggestionCount },
            { id: 'speakers', label: 'Speakers', count: speakers.data?.length },
            { id: 'history', label: 'History' },
          ]}
        >
          {(selected) => (
            <div className="p-3">
              {selected === 'evidence' && (
                <div
                  ref={evidenceFill.ref}
                  style={evidenceFill.style}
                  className="max-h-[70vh] overflow-y-auto pr-1"
                >
                  <EvidencePanel
                    projectId={projectId}
                    evidence={accepted}
                    observations={observations.data ?? []}
                    participantLabels={participantLabels}
                    focusedId={focused}
                    onFocus={setFocused}
                    onAddObservation={(e) => setObservationFor({ kind: 'evidence', evidence: e })}
                    onDelete={setDeleting}
                    readOnly={readOnly}
                  />
                </div>
              )}
              {selected === 'ai' && (
                <div
                  ref={aiFill.ref}
                  style={aiFill.style}
                  className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1"
                >
                  <AIRunSteps runKey={sourceRunKey(source.id)} />
                  <AISuggestionsPanel
                    projectId={projectId}
                    sourceId={source.id}
                    participantLabels={participantLabels}
                    focusedId={focused}
                    filterRequest={filterRequest}
                    onFocusEvidence={focusEvidence}
                    onEditObservation={setEditingSuggestion}
                    readOnly={readOnly}
                    consentHold={consentHold}
                  />
                </div>
              )}
              {selected === 'history' && (
                <HistoryPanel
                  projectId={projectId}
                  sourceId={source.id}
                  currentQuoteCount={evidence.data?.length ?? 0}
                  readOnly={readOnly}
                />
              )}
              {selected === 'speakers' && (
                <SpeakerPanel
                  projectId={projectId}
                  sourceId={source.id}
                  speakers={speakers.data ?? []}
                  participants={participants}
                  team={team}
                  currentUserId={user?.id ?? null}
                  readOnly={readOnly}
                />
              )}
            </div>
          )}
        </Tabs>
        {details && <div className="px-3 pb-3">{details}</div>}
      </aside>

      <ObservationDialog
        open={!!observationFor}
        onClose={() => setObservationFor(null)}
        quote={
          observationFor?.kind === 'selection'
            ? quoteOf(observationFor.selection).content
            : observationFor?.evidence.content
        }
        isPending={createEvidence.isPending || createObservation.isPending}
        onSave={async (input) => {
          if (!user || !observationFor) return;
          const ev =
            observationFor.kind === 'evidence'
              ? observationFor.evidence
              : await saveEvidence(observationFor.selection);
          if (!ev) return;
          await createObservation.mutateAsync({
            studyId: source.studyId,
            createdBy: user.id,
            input,
            evidenceIds: [ev.id],
          });
        }}
      />

      <ObservationDialog
        open={!!editingSuggestion}
        onClose={() => setEditingSuggestion(null)}
        observation={editingSuggestion ?? undefined}
        quote={editingSuggestion?.evidence[0]?.content}
        isPending={review.observation.isPending}
        onSave={async (input) => {
          if (!editingSuggestion) return;
          await review.observation.mutateAsync({
            id: editingSuggestion.id,
            accept: true,
            edits: input,
          });
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Remove this evidence?"
        description={
          deleting && deleting.observationIds.length > 0
            ? `It supports ${deleting.observationIds.length} observation(s); they stay but lose this evidence. The source text doesn't change.`
            : "The source text doesn't change. You can select it again later."
        }
        confirmLabel="Remove evidence"
        isPending={deleteEvidence.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteEvidence.mutateAsync(deleting.id).catch(() => undefined);
          setDeleting(null);
        }}
      />
    </div>
  );
}
