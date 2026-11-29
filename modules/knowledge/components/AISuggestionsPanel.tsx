'use client';

import Link from 'next/link';
import {
  Check,
  EyeOff,
  MessageSquarePlus,
  Pencil,
  Quote,
  Sparkles,
  Tag as TagIcon,
  X,
} from 'lucide-react';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { useCurrentUser } from '@/modules/auth';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { IconButton } from '@/shared/components/IconButton';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  useReviewSuggestions,
  useRunSuggestions,
  useSourceSuggestions,
  type SuggestionKind,
} from '../hooks/use-knowledge';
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

interface AISuggestionsPanelProps {
  projectId: string;
  sourceId: string;
  participantLabels: Map<string, string>;
  focusedId: string | null;
  onFocusEvidence: (id: string) => void;
  onEditObservation: (observation: Observation) => void;
  readOnly?: boolean;
}

function Why({ children }: { children: React.ReactNode }) {
  return (
    <p className="type-caption text-fg-secondary">
      <span className="font-medium text-fg">Why: </span>
      {children}
    </p>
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
export function AISuggestionsPanel({
  projectId,
  sourceId,
  participantLabels,
  focusedId,
  onFocusEvidence,
  onEditObservation,
  readOnly = false,
}: AISuggestionsPanelProps) {
  const { user } = useCurrentUser();
  const status = useAIStatus();
  const suggestions = useSourceSuggestions(projectId, sourceId);
  const run = useRunSuggestions(projectId, sourceId);
  const review = useReviewSuggestions(projectId, user?.id);

  if (status.isLoading || suggestions.isLoading) {
    return (
      <div className="flex flex-col gap-2" role="status">
        <span className="sr-only">Loading AI suggestions</span>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  const enabled = status.data?.aiEnabled ?? false;
  const plan = status.data?.plan ?? 'free';
  const engine = AI_ENGINES[plan];
  const atCap = plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const s = suggestions.data ?? { evidence: [], observations: [], tags: [], personalData: [] };
  const total = s.evidence.length + s.observations.length + s.tags.length + s.personalData.length;
  const busy = run.isPending ? run.variables : null;
  const canRun = enabled && !atCap && !readOnly && !run.isPending;

  const runButton = (kind: SuggestionKind, label: string, icon: typeof Quote) => (
    <Button
      size="sm"
      variant="secondary"
      leadingIcon={icon}
      disabled={!canRun}
      isLoading={busy === kind}
      loadingText="Reading…"
      onClick={() => run.mutate(kind)}
    >
      {label}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4" data-testid="ai-suggestions">
      {!enabled ? (
        <Notification tone="info" title="AI is off for this workspace">
          Turn it on in{' '}
          <Link href={`${ROUTES.settings}?tab=ai`} className="text-accent-text hover:underline">
            Settings → AI
          </Link>{' '}
          to get suggested evidence, observations and tags. Suggestions you already have stay here.
        </Notification>
      ) : atCap ? (
        <Notification tone="warning" title="Monthly AI limit reached">
          This workspace has used its AI limit for the month. An admin can raise it in{' '}
          <Link href={`${ROUTES.settings}?tab=ai`} className="text-accent-text hover:underline">
            Settings → AI
          </Link>
          .
        </Notification>
      ) : (
        <p className="type-caption text-fg-secondary">
          {engine.name} reads this source and suggests what to keep. Every suggestion points to the
          exact words and says why. Nothing is saved as research until you accept it.
          {plan === 'free' && ' Resigna Basic is the free, rule-based engine: it costs nothing.'}
        </p>
      )}

      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          {runButton('evidence', 'Find evidence', Sparkles)}
          {runButton('observations', 'Suggest observations', MessageSquarePlus)}
          {runButton('tags', 'Suggest tags', TagIcon)}
        </div>
      )}

      {total === 0 && (
        <p className="type-body-sm text-fg-secondary">
          No suggestions waiting. Start with Find evidence; observations and tags are suggested from
          evidence you accept.
        </p>
      )}

      {s.evidence.length > 0 && (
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
          <ul className="flex flex-col gap-2">
            {s.evidence.map((e) => {
              const who = e.participantId ? participantLabels.get(e.participantId) : null;
              return (
                <li
                  key={e.id}
                  id={`suggestion-${e.id}`}
                  className={cn(
                    'flex flex-col gap-2 rounded-control border border-dashed bg-surface p-3',
                    focusedId === e.id
                      ? 'border-accent bg-accent-subtle/40'
                      : 'border-accent-border',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onFocusEvidence(e.id)}
                    className="text-left type-body-sm text-fg focus-ring rounded-xs"
                    aria-label={`Show in source: ${e.content.slice(0, 80)}`}
                  >
                    <span className="line-clamp-4">“{e.content}”</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="accent">AI suggestion</Badge>
                    {who && <Badge tone="neutral">{who}</Badge>}
                    {!who && e.speaker && (
                      <span className="font-mono type-caption text-fg-secondary">{e.speaker}</span>
                    )}
                  </div>
                  {e.aiRationale && <Why>{e.aiRationale}</Why>}
                  {!readOnly && (
                    <ReviewButtons
                      onAccept={() => review.evidence.mutate({ ids: [e.id], accept: true })}
                      onDismiss={() => review.evidence.mutate({ ids: [e.id], accept: false })}
                      disabled={review.evidence.isPending}
                      label="evidence"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {s.personalData.length > 0 && (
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

      {s.observations.length > 0 && (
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
                  <Badge tone="accent">AI suggestion</Badge>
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
                  <ReviewButtons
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

      {s.tags.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Suggested tags">
          <SectionHeader icon={TagIcon} title="Tags" count={s.tags.length} />
          <ul className="flex flex-col gap-2">
            {s.tags.map((t) => (
              <li
                key={t.id}
                className="flex flex-col gap-1.5 rounded-control border border-dashed border-accent-border bg-surface p-3"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="accent">{t.tag.name}</Badge>
                  {t.tagIsNew && <span className="type-caption text-fg-secondary">new tag</span>}
                </div>
                <button
                  type="button"
                  onClick={() => onFocusEvidence(t.evidenceId)}
                  className="text-left type-caption text-fg-secondary hover:text-fg focus-ring rounded-xs"
                >
                  <span className="line-clamp-2">on “{t.evidenceContent}”</span>
                </button>
                {t.rationale && <Why>{t.rationale}</Why>}
                {!readOnly && (
                  <ReviewButtons
                    onAccept={() => review.tag.mutate({ suggestion: t, accept: true })}
                    onDismiss={() => review.tag.mutate({ suggestion: t, accept: false })}
                    disabled={review.tag.isPending}
                    label="tag"
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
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
