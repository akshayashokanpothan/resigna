'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, EyeOff, MessageSquarePlus, Pencil, Quote, Tag as TagIcon, X } from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { useBrief } from '@/modules/brief';
import { describeBriefTag, type AiBrief } from '@/modules/brief/domain/brief-context';
import {
  AITag,
  SUGGESTION_LIST,
  SuggestionRow,
  SuggestionViewToggle,
  SuggestionBadge,
} from '@/modules/ai/components/SuggestionRow';
import { useSuggestionView } from '@/stores/suggestion-view.store';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { IconButton } from '@/shared/components/IconButton';
import { Skeleton } from '@/shared/components/Skeleton';
import { cn } from '@/shared/utils/cn';
import { useAIRun } from '@/modules/ai/hooks/use-ai-run';
import { sourceRunKey, useReviewSuggestions, useSourceSuggestions } from '../hooks/use-knowledge';
import { EvidenceReview } from './EvidenceReview';
import { OBSERVATION_KIND_LABELS } from '../domain/knowledge.domain';
import type { Observation, PiiCategory } from '../types/knowledge.types';

export const PII_LABELS: Record<PiiCategory, string> = {
  name: 'Name',
  email: 'Email',
  phone: 'Phone number',
  address: 'Address',
  organisation: 'Organisation',
  id_number: 'ID number',
  health: 'Health detail',
  other: 'Personal detail',
};

type SuggestionFilter = 'all' | 'evidence' | 'personalData' | 'observations' | 'tags';

const FILTERS: { id: SuggestionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'personalData', label: 'Personal data' },
  { id: 'observations', label: 'Observations' },
  { id: 'tags', label: 'Tags' },
];

interface AISuggestionsPanelProps {
  /** When `n` changes, switch the list to this kind (a run was just started for it). */
  filterRequest?: { kind: 'evidence' | 'observations' | 'tags' | null; n: number };
  projectId: string;
  sourceId: string;
  participantLabels: Map<string, string>;
  focusedId: string | null;
  onFocusEvidence: (id: string) => void;
  onEditObservation: (observation: Observation) => void;
  readOnly?: boolean;
  /** Set when the participant's consent keeps AI from reading the source. */
  consentHold?: ConsentHold;
}

function Why({ children }: { children: React.ReactNode }) {
  return (
    <p className="type-caption text-fg-secondary">
      <span className="font-medium text-fg">Why: </span>
      {children}
    </p>
  );
}

/** How a suggestion relates to the project brief: which question, which assumption, or outside. */
function BriefChip({ tag, brief }: { tag: Observation['briefTag']; brief: AiBrief | null }) {
  const label = tag ? describeBriefTag(tag, brief) : null;
  if (!tag || !label) return null;
  const tone = tag.stance === 'contradicts' ? 'warning' : tag.outside ? 'neutral' : 'info';
  return (
    <div>
      <Badge tone={tone}>{label}</Badge>
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  count,
  action,
}: {
  icon: typeof Quote;
  title: string;
  count: number;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-1.5 type-label text-fg">
        <Icon size={14} aria-hidden="true" />
        {title}
        <span className="text-fg-secondary">({count})</span>
      </h3>
      {action}
    </div>
  );
}

/**
 * AI suggestions for one source, waiting for a person. Each suggestion shows
 * the exact words it rests on and why the AI suggested it. Nothing becomes
 * research until it is accepted; dismissed suggestions are not suggested again.
 */
/** Why AI can't read this source: whose consent holds it back, and where to change it. */
export interface ConsentHold {
  label: string;
  reason: 'limited' | 'pending';
  changeHref: string;
}

export function AISuggestionsPanel({
  projectId,
  sourceId,
  participantLabels,
  focusedId,
  filterRequest,
  onFocusEvidence,
  onEditObservation,
  readOnly = false,
  consentHold,
}: AISuggestionsPanelProps) {
  const { user } = useCurrentUser();
  const suggestions = useSourceSuggestions(projectId, sourceId);
  const brief = useBrief(projectId).data;
  const aiBrief: AiBrief | null = brief
    ? {
        questions: brief.researchQuestions,
        decision: brief.decision || null,
        goal: brief.goal || null,
        hypotheses: brief.hypotheses,
      }
    : null;
  const review = useReviewSuggestions(projectId, user?.id);

  const [picked, setPicked] = useState<SuggestionFilter>('all');
  const [seenRequest, setSeenRequest] = useState(filterRequest?.n ?? 0);
  if (filterRequest && filterRequest.n !== seenRequest) {
    setSeenRequest(filterRequest.n);
    if (filterRequest.kind) setPicked(filterRequest.kind);
  }
  const view = useSuggestionView();
  const run = useAIRun(sourceRunKey(sourceId));

  if (suggestions.isLoading) {
    return (
      <div className="flex flex-col gap-2" role="status">
        <span className="sr-only">Loading AI suggestions</span>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  const s = suggestions.data ?? { evidence: [], observations: [], tags: [], personalData: [] };
  const total = s.evidence.length + s.observations.length + s.tags.length + s.personalData.length;
  const counts: Record<SuggestionFilter, number> = {
    all: total,
    evidence: s.evidence.length,
    personalData: s.personalData.length,
    observations: s.observations.length,
    tags: s.tags.length,
  };
  // A kind with nothing left to review falls back to All.
  const filter: SuggestionFilter = counts[picked] > 0 ? picked : 'all';
  const show = (kind: Exclude<SuggestionFilter, 'all'>) =>
    counts[kind] > 0 && (filter === 'all' || filter === kind);

  return (
    <div className="flex flex-col gap-4" data-testid="ai-suggestions">
      {total > 0 && (
        <div
          role="group"
          aria-label="Show suggestions"
          className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-1.5 bg-surface px-1 py-1"
        >
          {FILTERS.filter((f) => f.id === 'all' || counts[f.id] > 0).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setPicked(f.id)}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-pill border px-2.5 type-label transition-colors duration-fast focus-ring',
                filter === f.id
                  ? 'border-accent bg-accent-subtle text-fg'
                  : 'border-border text-fg-secondary hover:border-border-strong hover:text-fg',
              )}
            >
              {f.label}
              <span className="font-mono text-2xs text-fg-secondary">{counts[f.id]}</span>
            </button>
          ))}
          <SuggestionViewToggle className="ml-auto" />
        </div>
      )}

      {total === 0 ? (
        consentHold && run?.status !== 'running' ? (
          <p className="type-body-sm text-fg-secondary" data-testid="consent-hold-empty">
            {consentHold.reason === 'limited'
              ? `AI can’t read what ${consentHold.label} said because they gave limited consent, so there is nothing to suggest here. `
              : `AI can’t read what ${consentHold.label} said until their consent is recorded, so there is nothing to suggest here. `}
            <Link href={consentHold.changeHref} className="text-accent-text hover:underline">
              Change consent
            </Link>
            , or select text in the source to save evidence yourself.
          </p>
        ) : (
          <p className="type-body-sm text-fg-secondary">
            {run?.status === 'running'
              ? 'Working on it. Suggestions appear here when it finishes.'
              : run?.status === 'done'
                ? 'That run found nothing new. Run it again, or select text in the source to save evidence yourself.'
                : 'No suggestions waiting. Use Find evidence above the text; observations and tags are suggested from evidence you accept.'}
          </p>
        )
      ) : (
        <p className="type-caption text-fg-secondary">
          Each suggestion shows the exact words and why. Nothing is saved until you accept it.
        </p>
      )}

      {view === 'list' ? (
        <>
          {show('evidence') && (
            <section className="flex flex-col gap-2" aria-label="Suggested evidence">
              <SectionHeader
                icon={Quote}
                title="Evidence"
                count={s.evidence.length}
                action={
                  !readOnly && (
                    <Button
                      size="sm"
                      variant="ghost"
                      leadingIcon={Check}
                      isLoading={review.evidence.isPending}
                      onClick={() =>
                        review.evidence.mutate({ ids: s.evidence.map((e) => e.id), accept: true })
                      }
                    >
                      Accept all
                    </Button>
                  )
                }
              />
              <ul className={SUGGESTION_LIST}>
                {s.evidence.map((e) => {
                  const who = e.participantId ? participantLabels.get(e.participantId) : null;
                  return (
                    <li key={e.id} id={`suggestion-${e.id}`}>
                      <SuggestionRow
                        highlighted={focusedId === e.id}
                        tag={<AITag />}
                        title={
                          <button
                            type="button"
                            onClick={() => onFocusEvidence(e.id)}
                            className="block w-full truncate rounded-xs text-left focus-ring"
                            aria-label={`Show in source: ${e.content.slice(0, 80)}`}
                          >
                            <span>“{e.content}”</span>
                          </button>
                        }
                        titleHint={e.content}
                        meta={
                          who ?? (e.speaker ? <span className="font-mono">{e.speaker}</span> : null)
                        }
                        actions={
                          !readOnly && (
                            <ReviewButtons
                              onAccept={() => review.evidence.mutate({ ids: [e.id], accept: true })}
                              onDismiss={() =>
                                review.evidence.mutate({ ids: [e.id], accept: false })
                              }
                              disabled={review.evidence.isPending}
                              label="evidence"
                            />
                          )
                        }
                      >
                        <p className="type-body-sm text-fg">“{e.content}”</p>
                        {e.aiRationale && <Why>{e.aiRationale}</Why>}
                      </SuggestionRow>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {show('personalData') && (
            <section className="flex flex-col gap-2" aria-label="Possible personal data">
              <SectionHeader
                icon={EyeOff}
                title="Possible personal data"
                count={s.personalData.length}
              />
              <p className="type-caption text-fg-secondary">
                Confirmed personal data is hidden from AI from now on. The source text itself never
                changes.
              </p>
              <ul className={cn(SUGGESTION_LIST, 'border-border-strong')}>
                {s.personalData.map((f) => (
                  <li key={f.id} id={`pii-${f.id}`}>
                    <SuggestionRow
                      highlighted={focusedId === `pii:${f.id}`}
                      tag={
                        <AITag
                          tone={f.detector === 'ai' ? 'accent' : 'neutral'}
                          srText={f.detector === 'ai' ? ' suggestion' : ''}
                        >
                          {f.detector === 'ai' ? 'AI' : 'Pattern match'}
                        </AITag>
                      }
                      title={<span className="font-mono">{f.content}</span>}
                      titleHint={f.content}
                      meta={<span className="text-warning-text">{PII_LABELS[f.category]}</span>}
                      actions={
                        !readOnly && (
                          <>
                            <IconButton
                              icon={EyeOff}
                              size="sm"
                              variant="primary"
                              label="Hide from AI"
                              disabled={review.pii.isPending}
                              onClick={() => review.pii.mutate({ id: f.id, accept: true })}
                            />
                            <IconButton
                              icon={X}
                              size="sm"
                              label="Not personal data"
                              tooltipSide="left"
                              disabled={review.pii.isPending}
                              onClick={() => review.pii.mutate({ id: f.id, accept: false })}
                            />
                          </>
                        )
                      }
                    >
                      {f.rationale ? <Why>{f.rationale}</Why> : null}
                    </SuggestionRow>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {show('observations') && (
            <section className="flex flex-col gap-2" aria-label="Suggested observations">
              <SectionHeader
                icon={MessageSquarePlus}
                title="Observations"
                count={s.observations.length}
              />
              <ul className={SUGGESTION_LIST}>
                {s.observations.map((o) => (
                  <li key={o.id}>
                    <SuggestionRow
                      tag={<AITag />}
                      title={o.content}
                      titleHint={o.content}
                      meta={o.kind ? OBSERVATION_KIND_LABELS[o.kind] : null}
                      actions={
                        !readOnly && (
                          <ReviewButtons
                            onAccept={() => review.observation.mutate({ id: o.id, accept: true })}
                            onEdit={() => onEditObservation(o)}
                            onDismiss={() => review.observation.mutate({ id: o.id, accept: false })}
                            disabled={review.observation.isPending}
                            label="observation"
                          />
                        )
                      }
                    >
                      <p className="type-body-sm text-fg">{o.content}</p>
                      <BriefChip tag={o.briefTag} brief={aiBrief} />
                      {o.aiRationale && <Why>{o.aiRationale}</Why>}
                      <ul
                        className="flex flex-col gap-1 border-l-2 border-accent-border pl-2"
                        aria-label="Evidence it rests on"
                      >
                        {o.evidence.map((ev) => (
                          <li key={ev.linkId}>
                            <button
                              type="button"
                              onClick={() => onFocusEvidence(ev.evidenceId)}
                              className="text-left type-caption text-fg-secondary hover:text-fg focus-ring rounded-xs"
                            >
                              <span className="line-clamp-2">“{ev.content}”</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </SuggestionRow>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {show('tags') && (
            <section className="flex flex-col gap-2" aria-label="Suggested tags">
              <SectionHeader icon={TagIcon} title="Tags" count={s.tags.length} />
              <ul className={SUGGESTION_LIST}>
                {groupByTag(s.tags).map((g) => (
                  <li key={g.key} aria-label={`Tag: ${g.name}, ${g.items.length} quotes`}>
                    <SuggestionRow
                      tag={<AITag />}
                      title={<span className="type-label text-accent-text">{g.name}</span>}
                      titleHint={g.name}
                      meta={`${g.items.length} ${g.items.length === 1 ? 'quote' : 'quotes'}${g.isNew ? ' · new tag' : ''}`}
                      defaultOpen
                      actions={
                        !readOnly && (
                          <TagGroupActions
                            onAccept={() =>
                              review.tagGroup.mutate({ suggestions: g.items, accept: true })
                            }
                            onDismiss={() =>
                              review.tagGroup.mutate({ suggestions: g.items, accept: false })
                            }
                            disabled={review.tagGroup.isPending || review.tag.isPending}
                            count={g.items.length}
                            name={g.name}
                          />
                        )
                      }
                    >
                      <TagGroupQuotes
                        items={g.items}
                        readOnly={readOnly}
                        onFocusEvidence={onFocusEvidence}
                        onReview={(t, accept) => review.tag.mutate({ suggestion: t, accept })}
                        disabled={review.tag.isPending || review.tagGroup.isPending}
                      />
                    </SuggestionRow>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          {show('evidence') && (
            <EvidenceReview
              items={s.evidence}
              participantLabels={participantLabels}
              focusedId={focusedId}
              onFocusEvidence={onFocusEvidence}
              onReview={(ids, accept) => review.evidence.mutate({ ids, accept })}
              pending={review.evidence.isPending}
              readOnly={readOnly}
            />
          )}

          {show('personalData') && (
            <section className="flex flex-col gap-2" aria-label="Possible personal data">
              <SectionHeader
                icon={EyeOff}
                title="Possible personal data"
                count={s.personalData.length}
              />
              <p className="type-caption text-fg-secondary">
                Confirmed personal data is hidden from AI from now on. The source text itself never
                changes.
              </p>
              <ul className="flex flex-col gap-2">
                {s.personalData.map((f) => (
                  <li
                    key={f.id}
                    id={`pii-${f.id}`}
                    className={cn(
                      'flex flex-col gap-2 rounded-control border border-dashed bg-surface p-3',
                      focusedId === `pii:${f.id}` ? 'border-warning' : 'border-border-strong',
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono type-body-sm text-fg">{f.content}</span>
                      <Badge tone="warning">{PII_LABELS[f.category]}</Badge>
                      <Badge tone={f.detector === 'ai' ? 'accent' : 'neutral'}>
                        {f.detector === 'ai' ? 'AI suggestion' : 'Pattern match'}
                      </Badge>
                    </div>
                    {f.rationale && <Why>{f.rationale}</Why>}
                    {!readOnly && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          leadingIcon={EyeOff}
                          disabled={review.pii.isPending}
                          onClick={() => review.pii.mutate({ id: f.id, accept: true })}
                        >
                          Hide from AI
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={review.pii.isPending}
                          onClick={() => review.pii.mutate({ id: f.id, accept: false })}
                        >
                          Not personal data
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {show('observations') && (
            <section className="flex flex-col gap-2" aria-label="Suggested observations">
              <SectionHeader
                icon={MessageSquarePlus}
                title="Observations"
                count={s.observations.length}
              />
              <ul className="flex flex-col gap-2">
                {s.observations.map((o) => (
                  <li
                    key={o.id}
                    className="flex flex-col gap-2 rounded-control border border-dashed border-accent-border bg-surface p-3"
                  >
                    <p className="type-body-sm text-fg">{o.content}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SuggestionBadge />
                      {o.kind && <Badge tone="neutral">{OBSERVATION_KIND_LABELS[o.kind]}</Badge>}
                    </div>
                    {o.aiRationale && <Why>{o.aiRationale}</Why>}
                    <ul
                      className="flex flex-col gap-1 border-l-2 border-accent-border pl-2"
                      aria-label="Evidence it rests on"
                    >
                      {o.evidence.map((ev) => (
                        <li key={ev.linkId}>
                          <button
                            type="button"
                            onClick={() => onFocusEvidence(ev.evidenceId)}
                            className="text-left type-caption text-fg-secondary hover:text-fg focus-ring rounded-xs"
                          >
                            <span className="line-clamp-2">“{ev.content}”</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {!readOnly && (
                      <ReviewButtonsCard
                        onAccept={() => review.observation.mutate({ id: o.id, accept: true })}
                        onEdit={() => onEditObservation(o)}
                        onDismiss={() => review.observation.mutate({ id: o.id, accept: false })}
                        disabled={review.observation.isPending}
                        label="observation"
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {show('tags') && (
            <section className="flex flex-col gap-2" aria-label="Suggested tags">
              <SectionHeader icon={TagIcon} title="Tags" count={s.tags.length} />
              <ul className="flex flex-col gap-2">
                {groupByTag(s.tags).map((g) => (
                  <li
                    key={g.key}
                    aria-label={`Tag: ${g.name}, ${g.items.length} quotes`}
                    className="flex flex-col gap-2 rounded-control border border-dashed border-accent-border bg-surface p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="accent">{g.name}</Badge>
                        <span className="type-caption text-fg-secondary">
                          {g.items.length} {g.items.length === 1 ? 'quote' : 'quotes'}
                          {g.isNew ? ' · new tag' : ''}
                        </span>
                      </span>
                      {!readOnly && (
                        <TagGroupActions
                          onAccept={() =>
                            review.tagGroup.mutate({ suggestions: g.items, accept: true })
                          }
                          onDismiss={() =>
                            review.tagGroup.mutate({ suggestions: g.items, accept: false })
                          }
                          disabled={review.tagGroup.isPending || review.tag.isPending}
                          count={g.items.length}
                          name={g.name}
                        />
                      )}
                    </div>
                    <TagGroupQuotes
                      items={g.items}
                      readOnly={readOnly}
                      onFocusEvidence={onFocusEvidence}
                      onReview={(t, accept) => review.tag.mutate({ suggestion: t, accept })}
                      disabled={review.tag.isPending || review.tagGroup.isPending}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ReviewButtons({
  onAccept,
  onEdit,
  onDismiss,
  disabled,
  label,
}: {
  onAccept: () => void;
  onEdit?: () => void;
  onDismiss: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <>
      <IconButton
        icon={Check}
        size="sm"
        variant="primary"
        label="Accept"
        disabled={disabled}
        onClick={onAccept}
      />
      {onEdit && (
        <IconButton icon={Pencil} size="sm" label="Edit" disabled={disabled} onClick={onEdit} />
      )}
      <IconButton
        icon={X}
        label={`Dismiss ${label} suggestion`}
        size="sm"
        tooltipSide="left"
        disabled={disabled}
        onClick={onDismiss}
      />
    </>
  );
}

/** Grid view (default): text buttons under the card. */
function ReviewButtonsCard({
  onAccept,
  onEdit,
  onDismiss,
  disabled,
  label,
}: {
  onAccept: () => void;
  onEdit?: () => void;
  onDismiss: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button size="sm" leadingIcon={Check} disabled={disabled} onClick={onAccept}>
        Accept
      </Button>
      {onEdit && (
        <Button
          size="sm"
          variant="secondary"
          leadingIcon={Pencil}
          disabled={disabled}
          onClick={onEdit}
        >
          Edit
        </Button>
      )}
      <IconButton
        icon={X}
        label={`Dismiss ${label} suggestion`}
        size="sm"
        disabled={disabled}
        onClick={onDismiss}
      />
    </div>
  );
}

type TagSuggestionItem = ReturnType<typeof useSourceSuggestions>['data'] extends
  { tags: (infer T)[] } | undefined
  ? T
  : never;

/**
 * Tag suggestions grouped by tag, so one tag found on several quotes is one
 * card ("Workaround · 3 quotes") with Accept all, and each quote can still be
 * accepted or dismissed on its own (E2E issue #6). Groups keep the order their
 * first quote appears in.
 */
function groupByTag(tags: TagSuggestionItem[]) {
  const groups = new Map<
    string,
    { key: string; name: string; isNew: boolean; items: TagSuggestionItem[] }
  >();
  for (const t of tags) {
    const key = t.tag.id ?? t.tag.name.toLowerCase();
    const g = groups.get(key) ?? { key, name: t.tag.name, isNew: t.tagIsNew, items: [] };
    g.items.push(t);
    groups.set(key, g);
  }
  return [...groups.values()];
}

function TagGroupActions({
  onAccept,
  onDismiss,
  disabled,
  count,
  name,
}: {
  onAccept: () => void;
  onDismiss: () => void;
  disabled: boolean;
  count: number;
  name: string;
}) {
  return (
    <span className="flex items-center gap-1">
      <Button
        size="sm"
        variant="ghost"
        leadingIcon={Check}
        onClick={onAccept}
        disabled={disabled}
        aria-label={`Accept “${name}” on all ${count} quotes`}
      >
        {count === 1 ? 'Accept' : 'Accept all'}
      </Button>
      <IconButton
        icon={X}
        size="sm"
        variant="ghost"
        label={`Dismiss “${name}” on all ${count} quotes`}
        onClick={onDismiss}
        disabled={disabled}
      />
    </span>
  );
}

function TagGroupQuotes({
  items,
  readOnly,
  onFocusEvidence,
  onReview,
  disabled,
}: {
  items: TagSuggestionItem[];
  readOnly?: boolean;
  onFocusEvidence: (id: string) => void;
  onReview: (t: TagSuggestionItem, accept: boolean) => void;
  disabled: boolean;
}) {
  return (
    <ul className="flex flex-col divide-y divide-border" aria-label="Quotes">
      {items.map((t) => (
        <li key={t.id} className="flex items-start justify-between gap-2 py-1.5">
          <span className="flex min-w-0 flex-col gap-0.5">
            <button
              type="button"
              onClick={() => onFocusEvidence(t.evidenceId)}
              className="text-left type-caption text-fg hover:text-accent-text focus-ring rounded-xs"
            >
              <span className="line-clamp-2">“{t.evidenceContent}”</span>
            </button>
            {t.rationale && <Why>{t.rationale}</Why>}
          </span>
          {!readOnly && items.length > 1 && (
            <span className="flex shrink-0 items-center">
              <IconButton
                icon={Check}
                size="sm"
                variant="ghost"
                label="Accept tag on this quote"
                onClick={() => onReview(t, true)}
                disabled={disabled}
              />
              <IconButton
                icon={X}
                size="sm"
                variant="ghost"
                label="Dismiss tag on this quote"
                onClick={() => onReview(t, false)}
                disabled={disabled}
              />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
