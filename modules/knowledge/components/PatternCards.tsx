'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  Layers,
  Search,
  SearchX,
  Sparkles,
  Split,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useCurrentUser } from '@/modules/auth';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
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

  return (
    <section aria-label="Patterns" className="border-b border-border">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-accent-subtle px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-2 type-caption text-fg-secondary">
          <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
          {status.isLoading
            ? 'AI suggestions'
            : !aiOn
              ? 'AI is off. Turn it on in Settings to look for patterns.'
              : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} looks for topics that come up in two or more sources, gaps in your evidence and quotes that disagree.`}
        </span>
        {!readOnly && (
          <span className="flex flex-wrap gap-2">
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
      <AIRunSteps runKey={patternsRunKey(projectId)} className="mx-3 mt-3 max-w-2xl" />
      <AIRunSteps runKey={gapsRunKey(projectId)} className="mx-3 mt-3 max-w-2xl" />
      {list.length > 0 && (
        <ul
          role="list"
          aria-label="Pattern cards"
          className="m-3 flex flex-col divide-y divide-border overflow-hidden rounded-card border border-dashed border-accent-border bg-surface"
        >
          {list.map((s) => (
            <PatternCard
              key={s.id}
              projectId={projectId}
              signal={s}
              participantLabels={participantLabels}
              readOnly={readOnly}
              busy={actions.makeTheme.isPending || actions.dismiss.isPending}
              onTheme={() => actions.makeTheme.mutate(s)}
              onDismiss={() => actions.dismiss.mutate(s)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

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
  const pushBack =
    s.kind === 'pattern' && s.contradicts.length > 0
      ? `${plural(s.contradicts.length, 'quote pushes', 'quotes push')} back.`
      : null;
  return (
    <li aria-label={`${kind.label}: ${s.topic}`} className="flex flex-col">
      {/* One line: what it is, the topic, where it was found and why, then the actions. */}
      <div className="flex h-11 min-w-0 items-center gap-2 pr-2 pl-1.5 hover:bg-layer-hover">
        {total > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Review evidence (${total})`}
            title={`Review evidence (${total})`}
            onClick={() => setOpen((v) => !v)}
            className="flex size-7 shrink-0 items-center justify-center rounded-control text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
          >
            <ChevronRight
              size={14}
              aria-hidden="true"
              className={cn('transition-transform duration-fast', open && 'rotate-90')}
            />
          </button>
        ) : (
          <span className="size-7 shrink-0" aria-hidden="true" />
        )}
        <span
          className={cn(
            'shrink-0 rounded-xs px-1.5 py-px type-caption',
            s.kind === 'pattern'
              ? 'bg-accent-subtle text-accent-text'
              : 'bg-warning-subtle text-warning-text',
          )}
          title={kind.caption}
        >
          {s.kind === 'pattern' ? 'AI' : kind.label}
          <span className="sr-only"> suggestion. {kind.caption}.</span>
        </span>
        <span className="max-w-[16rem] shrink-0 truncate type-label text-fg" title={s.topic}>
          “{s.topic}”
        </span>
        <span
          className="shrink-0 type-caption text-fg-secondary tabular-nums"
          data-testid="pattern-counts"
        >
          {s.kind === 'gap' && total === 0 ? 'No quotes yet' : patternCountLine(s)}
        </span>
        <span
          className="hidden min-w-0 flex-1 truncate type-caption text-fg-muted md:block"
          title={s.rationale}
        >
          {s.rationale}
        </span>
        <span className="min-w-0 flex-1 md:hidden" aria-hidden="true" />
        {pushBack && (
          <span
            className="flex shrink-0 items-center gap-1 type-caption text-warning-text"
            title={pushBack}
          >
            <TriangleAlert size={12} aria-hidden="true" />
            <span className="sr-only">{pushBack}</span>
            {s.contradicts.length}
          </span>
        )}
        <span className="flex shrink-0 items-center gap-1">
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
        </span>
      </div>
      {open && (
        <div className="flex flex-col gap-2 pr-3 pb-3 pl-10">
          <p className="type-caption text-fg-secondary md:hidden">{s.rationale}</p>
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
