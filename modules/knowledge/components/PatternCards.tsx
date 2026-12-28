'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  Layers,
  Search,
  SearchX,
  Sparkles,
  Split,
  TriangleAlert,
  X,
} from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import {
  AITag,
  SUGGESTION_LIST,
  SuggestionRow,
  SuggestionViewToggle,
  SuggestionBadge,
} from '@/modules/ai/components/SuggestionRow';
import { useSuggestionView } from '@/stores/suggestion-view.store';
import { Badge } from '@/shared/components/Badge';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { Button } from '@/shared/components/Button';
import { IconButton } from '@/shared/components/IconButton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  gapsRunKey,
  patternsRunKey,
  useFindGaps,
  useFindPatterns,
  useSignalActions,
  useSignals,
} from '../hooks/use-signals';
import type { PatternQuote, ResearchSignal } from '../types/knowledge.types';

interface PatternCardsProps {
  projectId: string;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Found in 3 of 4 sources · 3 of 4 participants", from counts the server worked out. */
export function patternCountLine(s: ResearchSignal): string {
  const sources = `Found in ${s.sourceCount} of ${plural(s.totalSources, 'source')}`;
  const people =
    s.totalParticipants > 0
      ? `${s.participantCount} of ${plural(s.totalParticipants, 'participant')}`
      : s.participantCount > 0
        ? plural(s.participantCount, 'participant')
        : null;
  return [sources, people].filter(Boolean).join(' · ');
}

/**
 * Pattern cards (Phase 4): topics that come up across two or more sources,
 * before anyone has made a theme of them. Each card says where it was found
 * and why, opens its quotes (and any that push back), and offers Create theme,
 * Investigate (search) or Dismiss. Nothing becomes a finding without a person.
 */
export function PatternCards({ projectId, participantLabels, readOnly }: PatternCardsProps) {
  const { user } = useCurrentUser();
  const signals = useSignals(projectId);
  const find = useFindPatterns(projectId);
  const findGaps = useFindGaps(projectId);
  const actions = useSignalActions(projectId, user?.id);
  const status = useAIStatus();

  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const list = signals.data ?? [];
  const view = useSuggestionView();
  const cardProps = (s: ResearchSignal) => ({
    projectId,
    signal: s,
    participantLabels,
    readOnly,
    busy: actions.makeTheme.isPending || actions.dismiss.isPending,
    onTheme: () => actions.makeTheme.mutate(s),
    onDismiss: () => actions.dismiss.mutate(s),
  });

  // The cards are folded into one line until asked for, so the themes below stay in view.
  // New suggestions (after Find patterns or Find gaps) open it.
  const [open, setOpen] = useState(false);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!signals.isSuccess) return;
    if (seen.current !== null && list.length > seen.current) setOpen(true);
    seen.current = list.length;
  }, [signals.isSuccess, list.length]);
  const count = (kind: ResearchSignal['kind']) => list.filter((s) => s.kind === kind).length;
  const summary = [
    count('pattern') > 0 && plural(count('pattern'), 'pattern'),
    count('gap') > 0 && plural(count('gap'), 'gap'),
    count('contradiction') > 0 && plural(count('contradiction'), 'contradiction'),
  ]
    .filter(Boolean)
    .join(' · ');
  const intro = status.isLoading
    ? 'AI suggestions'
    : !aiOn
      ? 'AI is off. Turn it on in Settings to look for patterns.'
      : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} looks for topics that come up in two or more sources, gaps in your evidence and quotes that disagree.`;

  return (
    <section aria-label="Patterns" className="border-b border-border">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-border bg-accent-subtle px-4 py-2 [&:not(:last-child)]:border-b">
        {list.length > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="pattern-cards"
            onClick={() => setOpen(!open)}
            title={intro}
            className="flex min-w-0 items-center gap-2 rounded-xs type-label text-fg focus-ring"
          >
            {open ? (
              <ChevronDown size={14} aria-hidden="true" />
            ) : (
              <ChevronRight size={14} aria-hidden="true" />
            )}
            <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
            <span className="truncate">
              {engine.name} found {plural(list.length, 'suggestion')} to review
            </span>
            <span className="truncate font-normal text-fg-secondary">{summary}</span>
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-2 type-caption text-fg-secondary">
            <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
            {intro}
          </span>
        )}
        {!readOnly && (
          <span className="flex flex-wrap items-center gap-2">
            {open && list.length > 0 && <SuggestionViewToggle />}
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={Sparkles}
              disabled={!aiOn || atCap || find.isPending}
              isLoading={find.isPending}
              loadingText="Looking…"
              onClick={() => find.mutate()}
            >
              Find patterns
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={SearchX}
              disabled={!aiOn || atCap || findGaps.isPending}
              isLoading={findGaps.isPending}
              loadingText="Checking…"
              onClick={() => findGaps.mutate()}
            >
              Find gaps
            </Button>
          </span>
        )}
      </div>
      <AIRunSteps
        runKey={patternsRunKey(projectId)}
        className="mx-auto my-3 w-[calc(100%-1.5rem)] max-w-2xl"
      />
      <AIRunSteps
        runKey={gapsRunKey(projectId)}
        className="mx-auto my-3 w-[calc(100%-1.5rem)] max-w-2xl"
      />
      {open &&
        list.length > 0 &&
        (view === 'list' ? (
          <ul
            id="pattern-cards"
            role="list"
            aria-label="Pattern cards"
            className={cn('m-3', SUGGESTION_LIST)}
          >
            {list.map((s) => (
              <PatternRow key={s.id} {...cardProps(s)} />
            ))}
          </ul>
        ) : (
          <ul
            id="pattern-cards"
            role="list"
            aria-label="Pattern cards"
            className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3"
          >
            {list.map((s) => (
              <PatternCard key={s.id} {...cardProps(s)} />
            ))}
          </ul>
        ))}
    </section>
  );
}

/** List view: one line, quotes under the chevron. */
function PatternRow({
  projectId,
  signal: s,
  participantLabels,
  readOnly,
  busy,
  onTheme,
  onDismiss,
}: {
  projectId: string;
  signal: ResearchSignal;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
  busy: boolean;
  onTheme: () => void;
  onDismiss: () => void;
}) {
  const total = s.supports.length + s.contradicts.length;
  const kind = KIND[s.kind];
  const pushBack =
    s.kind === 'pattern' && s.contradicts.length > 0
      ? `${plural(s.contradicts.length, 'quote pushes', 'quotes push')} back.`
      : null;
  return (
    <li aria-label={`${kind.label}: ${s.topic}`}>
      <SuggestionRow
        tag={
          s.kind === 'pattern' ? (
            <AITag title={kind.caption} srText={` suggestion. ${kind.caption}.`} />
          ) : (
            <AITag tone="warning" title={kind.caption} srText={`. AI suggestion. ${kind.caption}.`}>
              {kind.label}
            </AITag>
          )
        }
        title={<span className="type-label">“{s.topic}”</span>}
        titleHint={s.topic}
        meta={
          <span className="flex items-center gap-2">
            <span data-testid="pattern-counts">
              {s.kind === 'gap' && total === 0 ? 'No quotes yet' : patternCountLine(s)}
            </span>
            {pushBack && (
              <span className="flex items-center gap-1 text-warning-text" title={pushBack}>
                <TriangleAlert size={12} aria-hidden="true" />
                <span className="sr-only">{pushBack}</span>
                <span aria-hidden="true">{s.contradicts.length}</span>
              </span>
            )}
          </span>
        }
        reason={s.rationale}
        toggleLabel={total > 0 ? `Review evidence (${total})` : 'Show details'}
        actions={
          <>
            {!readOnly && s.kind === 'pattern' && (
              <Button size="sm" leadingIcon={Layers} disabled={busy} onClick={onTheme}>
                Create theme
              </Button>
            )}
            {s.themeId && s.kind !== 'pattern' && (
              <Button
                size="sm"
                variant="secondary"
                leadingIcon={Split}
                onClick={() => showTheme(s.themeId!)}
              >
                Open theme
              </Button>
            )}
            <Link
              href={ROUTES.research(s.topic)}
              aria-label="Investigate"
              title="Investigate in Research"
              className="flex size-7 items-center justify-center rounded-control text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
            >
              <Search size={14} aria-hidden="true" />
            </Link>
            {!readOnly && (
              <IconButton
                icon={X}
                size="sm"
                label="Dismiss"
                tooltipSide="left"
                disabled={busy}
                onClick={onDismiss}
              />
            )}
          </>
        }
      >
        {total > 0 && (
          <>
            {s.supports.length > 0 && (
              <QuoteList
                label={kind.supports}
                quotes={s.supports}
                projectId={projectId}
                participantLabels={participantLabels}
              />
            )}
            {s.contradicts.length > 0 && (
              <QuoteList
                label={kind.contradicts}
                quotes={s.contradicts}
                projectId={projectId}
                participantLabels={participantLabels}
                warning
              />
            )}
          </>
        )}
      </SuggestionRow>
    </li>
  );
}

/** Grid view (default): the full card. */
function PatternCard({
  projectId,
  signal: s,
  participantLabels,
  readOnly,
  busy,
  onTheme,
  onDismiss,
}: {
  projectId: string;
  signal: ResearchSignal;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
  busy: boolean;
  onTheme: () => void;
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const total = s.supports.length + s.contradicts.length;
  const kind = KIND[s.kind];
  return (
    <li
      aria-label={`${kind.label}: ${s.topic}`}
      className={cn(
        'flex flex-col gap-2 rounded-card border border-dashed bg-surface p-3',
        s.kind === 'pattern' ? 'border-accent-border' : 'border-warning-text/60',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SuggestionBadge />
        {s.kind !== 'pattern' && <Badge tone="warning">{kind.label}</Badge>}
        <span className="type-caption text-fg-secondary">{kind.caption}</span>
      </div>
      <p className="type-heading-sm text-fg">“{s.topic}”</p>
      <p className="type-body-sm text-fg" data-testid="pattern-counts">
        {s.kind === 'gap' && total === 0 ? 'No quotes yet' : patternCountLine(s)}
      </p>
      <p className="type-caption text-fg-secondary">{s.rationale}</p>
      {s.kind === 'pattern' && s.contradicts.length > 0 && (
        <p className="type-caption text-warning-text">
          {plural(s.contradicts.length, 'quote pushes', 'quotes push')} back.
        </p>
      )}

      {total > 0 && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1 self-start rounded-xs type-caption text-accent-text hover:underline focus-ring"
        >
          {open ? (
            <ChevronDown size={12} aria-hidden="true" />
          ) : (
            <ChevronRight size={12} aria-hidden="true" />
          )}
          Review evidence ({total})
        </button>
      )}
      {open && (
        <div className="flex flex-col gap-2">
          {s.supports.length > 0 && (
            <QuoteList
              label={kind.supports}
              quotes={s.supports}
              projectId={projectId}
              participantLabels={participantLabels}
            />
          )}
          {s.contradicts.length > 0 && (
            <QuoteList
              label={kind.contradicts}
              quotes={s.contradicts}
              projectId={projectId}
              participantLabels={participantLabels}
              warning
            />
          )}
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {!readOnly && s.kind === 'pattern' && (
          <Button size="sm" leadingIcon={Layers} disabled={busy} onClick={onTheme}>
            Create theme
          </Button>
        )}
        {s.themeId && s.kind !== 'pattern' && (
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={Split}
            onClick={() => showTheme(s.themeId!)}
          >
            Open theme
          </Button>
        )}
        <Link
          href={ROUTES.research(s.topic)}
          className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border px-3 type-label text-fg hover:bg-layer-hover focus-ring"
        >
          <Search size={14} aria-hidden="true" />
          Investigate
        </Link>
        {!readOnly && (
          <Button size="sm" variant="ghost" leadingIcon={X} disabled={busy} onClick={onDismiss}>
            Dismiss
          </Button>
        )}
      </div>
    </li>
  );
}

const KIND: Record<
  ResearchSignal['kind'],
  { label: string; caption: string; supports: string; contradicts: string }
> = {
  pattern: {
    label: 'Pattern',
    caption: 'Potential pattern detected',
    supports: 'Quotes that show it',
    contradicts: 'Quotes that push back',
  },
  gap: {
    label: 'Research gap',
    caption: 'Little evidence yet',
    supports: 'Quotes so far',
    contradicts: 'Quotes that push back',
  },
  contradiction: {
    label: 'Contradiction',
    caption: 'Quotes disagree',
    supports: 'Quotes that show trouble',
    contradicts: 'Quotes that say it works well',
  },
};

/** Scrolls the theme into view on the board and highlights it for a moment. */
function showTheme(id: string) {
  const el = document.getElementById(`theme-${id}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  el.classList.add('ring-2', 'ring-accent');
  window.setTimeout(() => el.classList.remove('ring-2', 'ring-accent'), 2400);
}

function QuoteList({
  label,
  quotes,
  projectId,
  participantLabels,
  warning,
}: {
  label: string;
  quotes: PatternQuote[];
  projectId: string;
  participantLabels: Map<string, string>;
  warning?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p className={warning ? 'type-label text-warning-text' : 'type-label text-fg-secondary'}>
        {label}
      </p>
      <ul
        aria-label={label}
        className={
          warning
            ? 'flex flex-col gap-1.5 border-l-2 border-warning-text pl-2'
            : 'flex flex-col gap-1.5 border-l-2 border-border pl-2'
        }
      >
        {quotes.map((q) => (
          <li key={q.evidenceId}>
            <Link
              href={ROUTES.source(projectId, q.sourceId, q.evidenceId)}
              className="block rounded-xs type-caption text-fg-secondary hover:text-fg focus-ring"
            >
              <span className="line-clamp-3">“{q.content}”</span>
              <span className="text-fg-muted">
                {q.participantId && participantLabels.get(q.participantId)
                  ? `${participantLabels.get(q.participantId)} · `
                  : ''}
                {q.sourceTitle}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
