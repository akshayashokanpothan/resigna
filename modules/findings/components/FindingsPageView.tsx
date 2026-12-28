'use client';

import { useState } from 'react';
import { ChevronDown, HelpCircle, Quote, ThumbsUp } from '@/shared/icons';
import { ArtifactView, fromShared } from '@/modules/artifacts/shared';
import { Badge } from '@/shared/components/Badge';
import { Logo } from '@/shared/components/Logo';
import { cn } from '@/shared/utils/cn';
import { formatDate } from '@/shared/utils/format';
import { hasNewerVersion, supportLine } from '../domain/findings.domain';
import type {
  FindingsReactions,
  ReactionKind,
  RenderedBlock,
  RenderedPage,
} from '../types/findings.types';

const OPPORTUNITY_KINDS: Record<string, string> = {
  opportunity: 'Opportunity',
  how_might_we: 'How might we',
  recommendation: 'Recommendation',
  hypothesis: 'Hypothesis',
  problem: 'Problem',
};
const PRIORITY: Record<string, string> = { now: 'Now', next: 'Next', later: 'Later' };
const CONFIDENCE: Record<string, string> = {
  low: 'Low confidence',
  medium: 'Medium confidence',
  high: 'High confidence',
};

interface ReactionProps {
  data: FindingsReactions | undefined;
  /** Absent when the reader is not signed in. */
  onReact?: (blockId: string, kind: ReactionKind | null) => void;
}

interface FindingsPageViewProps {
  page: RenderedPage;
  /** Called when a reader opens the evidence behind a block. */
  onExpand?: (blockId: string) => void;
  reactions?: ReactionProps;
  /** The author's preview: marks items changed since the page was published. */
  publishedAt?: string | null;
  /** Show the app chrome (logo header and footer) of a standalone page. */
  standalone?: boolean;
}

function ReactionBar({
  blockId,
  reactions,
  showCounts,
}: {
  blockId: string;
  reactions: ReactionProps;
  showCounts: boolean;
}) {
  const counts = reactions.data?.counts[blockId];
  const mine = reactions.data?.mine[blockId];
  const buttons: { kind: ReactionKind; label: string; icon: typeof ThumbsUp }[] = [
    { kind: 'helpful', label: 'Helpful', icon: ThumbsUp },
    { kind: 'question', label: 'I have a question', icon: HelpCircle },
  ];
  if (!reactions.onReact && !showCounts) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Your reaction">
      {buttons.map(({ kind, label, icon: Icon }) => {
        const n = counts?.[kind] ?? 0;
        const on = mine === kind;
        return (
          <button
            key={kind}
            type="button"
            disabled={!reactions.onReact}
            aria-pressed={on}
            onClick={() => reactions.onReact?.(blockId, on ? null : kind)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-control border px-2.5 type-caption transition-colors',
              'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus',
              on
                ? 'border-accent bg-accent-subtle text-accent-text'
                : 'border-border text-fg-secondary hover:bg-layer-hover',
              !reactions.onReact && 'cursor-default hover:bg-transparent',
            )}
          >
            <Icon size={14} aria-hidden="true" />
            {reactions.onReact ? label : kind === 'helpful' ? 'Helpful' : 'Questions'}
            {showCounts && n > 0 && <span className="font-medium text-fg">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Evidence({
  block,
  onExpand,
}: {
  block: Extract<RenderedBlock, { kind: 'insight' }>;
  onExpand?: (blockId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const s = block.support;
  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="type-caption text-fg-secondary">{supportLine(s)}</span>
        {s.items.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => {
              if (!open) onExpand?.(block.id);
              setOpen(!open);
            }}
            className="inline-flex items-center gap-1 rounded-control px-1.5 py-1 type-caption text-accent-text hover:bg-layer-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            {open ? 'Hide evidence' : 'Show evidence'}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={cn('transition-transform', open && 'rotate-180')}
            />
          </button>
        )}
      </div>
      {s.contradicting > 0 && (
        <p className="mt-1.5 type-caption text-fg-secondary">
          {s.contradicting === 1
            ? '1 quote points the other way.'
            : `${s.contradicting} quotes point the other way.`}
        </p>
      )}
      {open && (
        <ul
          role="list"
          aria-label="Quotes behind this insight"
          className="mt-3 flex flex-col gap-3"
        >
          {s.items.map((q, n) => (
            <li key={n} className="flex gap-2.5">
              <Quote size={14} className="mt-1 shrink-0 text-fg-muted" aria-hidden="true" />
              <div className="min-w-0">
                <p className="type-body-sm text-fg">“{q.text}”</p>
                <p className="mt-0.5 type-caption text-fg-secondary">
                  {q.participant ? `${q.participant} · ` : ''}
                  {q.source}
                  {q.date ? ` · ${formatDate(q.date)}` : ''}
                </p>
              </div>
            </li>
          ))}
          {s.quotes > s.items.length && (
            <li className="type-caption text-fg-secondary">
              and {s.quotes - s.items.length} more in the research
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function Card({
  children,
  label,
  nudge,
}: {
  children: React.ReactNode;
  label: React.ReactNode;
  nudge?: boolean;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {label}
        {nudge && <Badge tone="warning">Newer version available</Badge>}
      </div>
      {children}
    </section>
  );
}

/**
 * A Findings page as a reader sees it. The same view serves the public link,
 * the signed-in read and the author's preview; the database already removed
 * anything a reader may not see.
 */
export function FindingsPageView({
  page,
  onExpand,
  reactions,
  publishedAt,
  standalone,
}: FindingsPageViewProps) {
  const body = (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-5 py-8">
      <header className="flex flex-col gap-2">
        {page.workspace && <p className="type-caption text-fg-secondary">{page.workspace}</p>}
        <h1 className="type-heading-lg text-fg">{page.title}</h1>
        {page.publishedAt && (
          <p className="type-caption text-fg-secondary">Updated {formatDate(page.publishedAt)}</p>
        )}
        {page.intro && (
          <p className="mt-1 whitespace-pre-line type-body text-fg-secondary">{page.intro}</p>
        )}
      </header>

      {page.blocks.length === 0 && (
        <p className="type-body-sm text-fg-secondary">Nothing on this page yet.</p>
      )}

      {page.blocks.map((b) => {
        const nudge = hasNewerVersion(b, publishedAt ?? null);
        const reactionBar = reactions && (
          <ReactionBar blockId={b.id} reactions={reactions} showCounts />
        );
        switch (b.kind) {
          case 'heading':
            return (
              <h2 key={b.id} className="mt-4 type-heading-md text-fg">
                {b.text}
              </h2>
            );
          case 'text':
            return (
              <p key={b.id} className="whitespace-pre-line type-body text-fg">
                {b.text}
              </p>
            );
          case 'insight':
            return (
              <Card
                key={b.id}
                nudge={nudge}
                label={
                  <>
                    <Badge tone="accent">Insight</Badge>
                    {b.confidence && (
                      <span className="type-caption text-fg-secondary">
                        {CONFIDENCE[b.confidence]}
                      </span>
                    )}
                  </>
                }
              >
                <h3 className="type-heading-sm text-fg">{b.statement}</h3>
                {b.description && (
                  <p className="mt-1 whitespace-pre-line type-body-sm text-fg-secondary">
                    {b.description}
                  </p>
                )}
                <Evidence block={b} onExpand={onExpand} />
                {reactionBar}
              </Card>
            );
          case 'opportunity':
            return (
              <Card
                key={b.id}
                nudge={nudge}
                label={
                  <>
                    <Badge tone="success">
                      {OPPORTUNITY_KINDS[b.opportunityKind] ?? 'Opportunity'}
                    </Badge>
                    {b.priority && (
                      <span className="type-caption text-fg-secondary">{PRIORITY[b.priority]}</span>
                    )}
                  </>
                }
              >
                <h3 className="type-heading-sm text-fg">{b.title}</h3>
                {b.description && (
                  <p className="mt-1 whitespace-pre-line type-body-sm text-fg-secondary">
                    {b.description}
                  </p>
                )}
                {reactionBar}
              </Card>
            );
          case 'decision':
            return (
              <Card
                key={b.id}
                nudge={nudge}
                label={
                  <>
                    <Badge tone="neutral">Decision</Badge>
                    {b.decidedAt && (
                      <span className="type-caption text-fg-secondary">
                        Decided {formatDate(b.decidedAt)}
                      </span>
                    )}
                  </>
                }
              >
                <h3 className="type-heading-sm text-fg">{b.title}</h3>
                {b.rationale && (
                  <p className="mt-1 whitespace-pre-line type-body-sm text-fg-secondary">
                    {b.rationale}
                  </p>
                )}
                {reactionBar}
              </Card>
            );
          case 'artifact': {
            const shared = fromShared(b.artifact);
            return (
              <Card key={b.id} nudge={nudge} label={<Badge tone="neutral">{shared.title}</Badge>}>
                <ArtifactView projectId={null} doc={shared.doc} showName={false} />
                {reactionBar}
              </Card>
            );
          }
        }
      })}

      {page.showFooter && (
        <p className="mt-4 type-caption text-fg-secondary">
          Every finding rests on research evidence. Quotes appear only where the participant agreed,
          and people are shown by code.
        </p>
      )}
    </article>
  );

  if (!standalone) return body;
  return (
    <div className="min-h-screen bg-canvas">
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <Logo height={20} />
        <span className="type-caption text-fg-secondary">Findings, shared read-only</span>
      </header>
      <main>{body}</main>
      {page.showFooter && (
        <footer className="border-t border-border px-5 py-4 text-center type-caption text-fg-secondary">
          Made with Resigna
        </footer>
      )}
    </div>
  );
}

/** What a link shows when it was turned off, expired, or never existed. */
export function FindingsGone() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-5 text-center">
      <Logo height={20} />
      <h1 className="type-heading-md text-fg">This page isn’t available</h1>
      <p className="max-w-md type-body-sm text-fg-secondary">
        It may have been turned off or expired. Ask the person who shared it for a new link.
      </p>
    </div>
  );
}
