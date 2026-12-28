'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, X } from '@/shared/icons';
import { useSuggestionLabel } from '@/modules/ai/hooks/use-suggestion-label';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import {
  rankEvidence,
  TOP_PICKS,
  type EvidenceStrength,
  type RankedEvidence,
} from '../domain/evidence-review.domain';
import type { Evidence } from '../types/knowledge.types';

type Chip = 'all' | EvidenceStrength | 'duplicates';

const STRENGTH_LABEL: Record<EvidenceStrength, string> = {
  strong: 'Strong',
  medium: 'Medium',
  weak: 'Weak',
};
const BARS: Record<EvidenceStrength, number> = { strong: 3, medium: 2, weak: 1 };

function Meter({ strength }: { strength: EvidenceStrength }) {
  return (
    <span
      className="inline-flex items-end gap-0.5"
      role="img"
      aria-label={`${STRENGTH_LABEL[strength]} match`}
      title={`${STRENGTH_LABEL[strength]} match`}
    >
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn('w-1 rounded-xs', n <= BARS[strength] ? 'bg-accent' : 'bg-border')}
          style={{ height: 4 + n * 3 }}
        />
      ))}
    </span>
  );
}

interface EvidenceReviewProps {
  items: Evidence[];
  participantLabels: Map<string, string>;
  focusedId: string | null;
  onFocusEvidence: (id: string) => void;
  /** Accept or dismiss these suggestions. */
  onReview: (ids: string[], accept: boolean) => void;
  pending: boolean;
  readOnly: boolean;
}

/**
 * Evidence suggestions as a short review list: the best five are ticked and
 * shown first, the rest wait under "More", repeats are flagged and never ticked.
 * One bar at the bottom accepts everything ticked.
 */
export function EvidenceReview({
  items,
  participantLabels,
  focusedId,
  onFocusEvidence,
  onReview,
  pending,
  readOnly,
}: EvidenceReviewProps) {
  const engine = useSuggestionLabel();
  const ranked = useMemo(() => rankEvidence(items), [items]);
  const [chip, setChip] = useState<Chip>('all');
  const [expanded, setExpanded] = useState(false);
  const [whyOpen, setWhyOpen] = useState<Set<string>>(new Set());
  // Only what the person changed; everything else follows the ranking.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const lastClicked = useRef<number | null>(null);

  const isTicked = (r: RankedEvidence, index: number) =>
    touched[r.evidence.id] ?? (index < TOP_PICKS && !r.duplicateOf);

  const counts = {
    all: ranked.length,
    strong: ranked.filter((r) => r.strength === 'strong' && !r.duplicateOf).length,
    medium: ranked.filter((r) => r.strength === 'medium' && !r.duplicateOf).length,
    weak: ranked.filter((r) => r.strength === 'weak' && !r.duplicateOf).length,
    duplicates: ranked.filter((r) => r.duplicateOf).length,
  };
  const chips = (['all', 'strong', 'medium', 'duplicates'] as Chip[]).filter(
    (c) => c === 'all' || counts[c] > 0,
  );
  const activeChip: Chip = counts[chip] > 0 ? chip : 'all';

  const indexed = ranked.map((r, index) => ({ r, index }));
  const filtered = indexed.filter(({ r }) =>
    activeChip === 'all'
      ? true
      : activeChip === 'duplicates'
        ? !!r.duplicateOf
        : r.strength === activeChip && !r.duplicateOf,
  );
  const collapsed = activeChip === 'all' && !expanded && filtered.length > TOP_PICKS;
  const shown = collapsed ? filtered.slice(0, TOP_PICKS) : filtered;
  const hiddenCount = filtered.length - shown.length;

  const tickedIds = ranked.filter((r, i) => isTicked(r, i)).map((r) => r.evidence.id);
  const topCount = Math.min(TOP_PICKS, ranked.filter((r) => !r.duplicateOf).length);
  const topAllTicked = ranked.slice(0, topCount).every((r, i) => isTicked(r, i));

  function toggle(r: RankedEvidence, index: number, shift: boolean) {
    const next = !isTicked(r, index);
    const patch: Record<string, boolean> = { [r.evidence.id]: next };
    if (shift && lastClicked.current != null) {
      const from = Math.min(lastClicked.current, index);
      const to = Math.max(lastClicked.current, index);
      for (let i = from; i <= to; i++) {
        const row = ranked[i];
        if (row) patch[row.evidence.id] = next;
      }
    }
    lastClicked.current = index;
    setTouched((t) => ({ ...t, ...patch }));
  }

  function setTopPicks(on: boolean) {
    setTouched((t) => {
      const patch = { ...t };
      ranked.slice(0, topCount).forEach((r) => (patch[r.evidence.id] = on));
      return patch;
    });
  }

  function toggleWhy(id: string) {
    setWhyOpen((w) => {
      const next = new Set(w);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const participants = Array.from(
    new Set(items.map((e) => (e.participantId ? participantLabels.get(e.participantId) : null))),
  ).filter(Boolean) as string[];
  const engineNote = engine.ruleBased ? `${engine.label} · word-rule ranking` : engine.label;

  return (
    <section className="flex flex-col gap-2" aria-label="Suggested evidence">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h3 className="type-label text-fg">
          Evidence <span className="text-fg-secondary">({ranked.length})</span>
          {participants.length > 0 && (
            <span className="ml-1.5 font-normal text-fg-secondary">
              · {participants.join(', ')}
            </span>
          )}
        </h3>
        <span className="type-caption text-fg-secondary">{engineNote}</span>
      </div>

      <div
        role="group"
        aria-label="Filter evidence"
        className="flex flex-wrap items-center gap-1.5"
      >
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={activeChip === c}
            onClick={() => setChip(c)}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-pill border px-2 type-caption transition-colors duration-fast focus-ring',
              activeChip === c
                ? 'border-accent bg-accent-subtle text-fg'
                : 'border-border text-fg-secondary hover:border-border-strong hover:text-fg',
            )}
          >
            {c === 'all' ? 'All' : c === 'duplicates' ? 'Duplicates' : STRENGTH_LABEL[c]}
            <span className="font-mono text-2xs">{counts[c]}</span>
          </button>
        ))}
      </div>

      {!readOnly && activeChip === 'all' && topCount > 0 && (
        <label className="flex items-center gap-2 type-caption text-fg-secondary">
          <input
            type="checkbox"
            checked={topAllTicked}
            onChange={(e) => setTopPicks(e.target.checked)}
            className="size-3.5 accent-[var(--color-accent,#6E5CF6)]"
          />
          Top {topCount} selected
        </label>
      )}

      <ul
        className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-dashed border-accent-border bg-surface"
        onKeyDown={(ev) => {
          if (readOnly || pending) return;
          const target = ev.target as HTMLElement;
          if (ev.key === 'Enter' && target.dataset.role === 'tick' && tickedIds.length > 0) {
            ev.preventDefault();
            onReview(tickedIds, true);
          }
        }}
      >
        {shown.map(({ r, index }) => {
          const e = r.evidence;
          const ticked = isTicked(r, index);
          const open = whyOpen.has(e.id);
          const isMore = activeChip === 'all' && index >= TOP_PICKS;
          return (
            <li
              key={e.id}
              id={`suggestion-${e.id}`}
              className={cn(
                'group flex items-start gap-2 px-2.5 py-2',
                focusedId === e.id && 'bg-accent-subtle/40',
                r.duplicateOf && 'opacity-80',
              )}
              onKeyDown={(ev) => {
                if (!readOnly && !pending && ev.key.toLowerCase() === 'x') {
                  ev.preventDefault();
                  onReview([e.id], false);
                }
              }}
            >
              {!readOnly && (
                <input
                  type="checkbox"
                  data-role="tick"
                  checked={ticked}
                  onChange={() => undefined}
                  onClick={(ev) => toggle(r, index, ev.shiftKey)}
                  aria-label={`Select: ${e.content.slice(0, 60)}`}
                  className="mt-1 size-3.5 shrink-0 accent-[var(--color-accent,#6E5CF6)]"
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => onFocusEvidence(e.id)}
                  className="text-left type-body-sm text-fg focus-ring rounded-xs"
                  aria-label={`Show in source: ${e.content.slice(0, 80)}`}
                >
                  <span className="line-clamp-2">“{e.content}”</span>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Meter strength={r.strength} />
                  <span className="type-caption text-fg-secondary">
                    {STRENGTH_LABEL[r.strength]}
                  </span>
                  {isMore && <span className="type-caption text-fg-secondary">· More</span>}
                  {r.duplicateOf && <Badge tone="warning">duplicate</Badge>}
                  {e.aiRationale && (
                    <button
                      type="button"
                      onClick={() => toggleWhy(e.id)}
                      aria-expanded={open}
                      className="inline-flex items-center gap-0.5 type-caption text-fg-secondary hover:text-fg focus-ring rounded-xs"
                    >
                      {open ? (
                        <ChevronDown size={12} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={12} aria-hidden="true" />
                      )}
                      Why
                    </button>
                  )}
                </div>
                {open && e.aiRationale && (
                  <p className="type-caption text-fg-secondary">{e.aiRationale}</p>
                )}
              </div>
              {!readOnly && (
                <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-within:opacity-100">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => onReview([e.id], true)}
                    aria-label={`Accept evidence: ${e.content.slice(0, 60)}`}
                    className="inline-flex size-6 items-center justify-center rounded-control text-fg-secondary hover:bg-accent-subtle hover:text-fg focus-ring"
                  >
                    <Check size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => onReview([e.id], false)}
                    aria-label={`Dismiss evidence: ${e.content.slice(0, 60)}`}
                    className="inline-flex size-6 items-center justify-center rounded-control text-fg-secondary hover:bg-accent-subtle hover:text-fg focus-ring"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {hiddenCount > 0 && (
        <Button size="sm" variant="ghost" onClick={() => setExpanded(true)}>
          Show {hiddenCount} more
        </Button>
      )}
      {expanded && activeChip === 'all' && filtered.length > TOP_PICKS && (
        <Button size="sm" variant="ghost" onClick={() => setExpanded(false)}>
          Show top {TOP_PICKS} only
        </Button>
      )}

      {!readOnly && (
        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-2 border-t border-border bg-surface px-1 py-2">
          <span className="type-caption text-fg-secondary" aria-live="polite">
            {tickedIds.length} selected
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              disabled={pending || tickedIds.length === 0}
              onClick={() => onReview(tickedIds, false)}
            >
              Skip
            </Button>
            <Button
              size="sm"
              leadingIcon={Check}
              isLoading={pending}
              disabled={tickedIds.length === 0}
              onClick={() => onReview(tickedIds, true)}
            >
              Accept {tickedIds.length}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
