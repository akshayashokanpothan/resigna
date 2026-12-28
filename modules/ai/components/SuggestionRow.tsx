'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronRight, LayoutGrid, List } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { cn } from '@/shared/utils/cn';
import { useSuggestionViewStore } from '@/stores/suggestion-view.store';
import { useSuggestionLabel } from '../hooks/use-suggestion-label';

/**
 * How AI suggestions look in List view (see SuggestionViewToggle; Grid, the default,
 * shows each one as a full card): one 44 px line each, in one list,
 * so a run that returns many doesn't push the page around. The line holds the
 * tag, the suggestion, its counts and why (cut short; full text on hover) and
 * the review actions. The chevron opens the rest (quotes, trace) under the line.
 */

/** The list that holds suggestion rows: one dashed frame, rows split by a rule. */
export const SUGGESTION_LIST =
  'flex flex-col divide-y divide-border overflow-hidden rounded-card border border-dashed border-accent-border bg-surface';

/**
 * Small "AI" tag ("Basic" when Resigna Basic, the rule-based engine, made it);
 * screen readers and text search read the full name.
 */
export function AITag({
  children,
  tone = 'accent',
  title,
  srText,
}: {
  children?: ReactNode;
  tone?: 'accent' | 'warning' | 'neutral';
  title?: string;
  srText?: string;
}) {
  const engine = useSuggestionLabel();
  const sr = srText ?? (engine.ruleBased ? ' suggestion from Resigna Basic' : ' suggestion');
  return (
    <span
      title={title}
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-xs px-1.5 type-caption',
        tone === 'accent' && 'bg-accent-subtle text-accent-text',
        tone === 'warning' && 'bg-warning-subtle text-warning-text',
        tone === 'neutral' && 'bg-layer-hover text-fg-secondary',
      )}
    >
      {children ?? engine.short}
      {sr && <span className="sr-only">{sr}</span>}
    </span>
  );
}

export function SuggestionRow({
  tag,
  title,
  titleHint,
  meta,
  reason,
  actions,
  children,
  toggleLabel = 'Show details',
  defaultOpen = false,
  highlighted,
  className,
}: {
  /** Usually <AITag />, plus any kind tag. */
  tag?: ReactNode;
  /** The suggestion itself, cut to one line. */
  title: ReactNode;
  /** Full text of the title, on hover. */
  titleHint?: string;
  /** Counts, kept whole. */
  meta?: ReactNode;
  /** Why it was suggested, cut to one line (hidden on narrow screens; shown when opened). */
  reason?: string | null;
  actions?: ReactNode;
  /** What opens under the line; no chevron when there is nothing to open. */
  children?: ReactNode;
  toggleLabel?: string;
  defaultOpen?: boolean;
  highlighted?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const hasMore = !!children || !!reason;
  return (
    <div className={cn('flex flex-col', highlighted && 'bg-accent-subtle/40', className)}>
      <div className="flex min-h-11 min-w-0 items-center gap-2 py-1 pr-2 pl-1.5 transition-colors duration-fast hover:bg-layer-hover">
        {hasMore ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={toggleLabel}
            title={toggleLabel}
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
        {tag}
        <span className="min-w-0 shrink truncate type-body-sm text-fg" title={titleHint}>
          {title}
        </span>
        {meta && (
          <span className="shrink-0 type-caption text-fg-secondary tabular-nums">{meta}</span>
        )}
        {reason ? (
          <span
            className="hidden min-w-0 flex-1 truncate type-caption text-fg-muted lg:block"
            title={reason}
          >
            {reason}
          </span>
        ) : null}
        <span className={cn('min-w-0 flex-1', reason && 'lg:hidden')} aria-hidden="true" />
        {actions && <span className="flex shrink-0 items-center gap-1">{actions}</span>}
      </div>
      {open && (
        <div className="flex flex-col gap-2 pr-3 pb-3 pl-10">
          {reason && <p className="type-caption text-fg-secondary lg:hidden">{reason}</p>}
          {children}
        </div>
      )}
    </div>
  );
}

/** Grid (full cards, default) or List (one line each). One choice for every suggestion list. */
export function SuggestionViewToggle({ className }: { className?: string }) {
  const view = useSuggestionViewStore((s) => s.view);
  const setView = useSuggestionViewStore((s) => s.setView);
  return (
    <div
      role="group"
      aria-label="Suggestion view"
      className={cn(
        'flex shrink-0 rounded-control border border-border bg-surface p-0.5',
        className,
      )}
    >
      {(
        [
          { id: 'grid', label: 'Grid', icon: LayoutGrid },
          { id: 'list', label: 'List', icon: List },
        ] as const
      ).map((v) => (
        <button
          key={v.id}
          type="button"
          aria-pressed={view === v.id}
          onClick={() => setView(v.id)}
          className={cn(
            'inline-flex h-6 items-center gap-1.5 rounded-xs px-2 type-label focus-ring',
            view === v.id ? 'bg-layer-selected text-fg' : 'text-fg-secondary hover:text-fg',
          )}
        >
          <v.icon size={14} aria-hidden="true" />
          {v.label}
        </button>
      ))}
    </div>
  );
}

/** The "AI suggestion" badge on a suggestion card; says "Resigna Basic" when the rule-based engine made it. */
export function SuggestionBadge() {
  const { label } = useSuggestionLabel();
  return <Badge tone="accent">{label}</Badge>;
}

/**
 * Where an item stands in review: "Accepted" (kept, counts in the results) or
 * "Needs review" (a suggestion nobody has accepted yet, so it doesn't count).
 */
export function ReviewStateBadge({ state }: { state: 'accepted' | 'suggested' }) {
  return state === 'accepted' ? (
    <Badge tone="success">
      <Check size={12} aria-hidden="true" />
      Accepted
    </Badge>
  ) : (
    <Badge tone="warning">Needs review</Badge>
  );
}

/** One line above a list: how many are accepted and how many still wait for a decision. */
export function ReviewSummary({
  noun,
  accepted,
  suggested,
}: {
  noun: string;
  accepted: number;
  suggested: number;
}) {
  return (
    <p className="type-caption text-fg-secondary" data-testid="review-summary">
      <span className="text-success-text">{accepted} accepted</span>
      {suggested > 0 && (
        <>
          {' · '}
          <span className="text-warning-text">
            {suggested} {suggested === 1 ? noun : `${noun}s`} waiting for your review
          </span>
        </>
      )}
    </p>
  );
}
