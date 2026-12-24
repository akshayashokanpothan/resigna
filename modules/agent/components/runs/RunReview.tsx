'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Checkbox } from '@/shared/components/Choice';
import { NetworkError } from '@/shared/components/ErrorPage';
import { ReviewBar } from '@/shared/components/Run';
import { SkeletonCard } from '@/shared/components/Skeleton';
import { plural } from '../../domain/run.domain';
import { useDecideRun, useRunReview } from '../../hooks/use-runs';
import type {
  EvidenceReviewData,
  InsightReviewData,
  ReviewDecision,
  ReviewGroup,
  ReviewKind,
  ReviewQuote,
  RunClaim,
} from '../../types/run.types';
import { Quotes } from './Quotes';
import { ReviewItem } from './ReviewItem';
import { TicketReview } from './TicketReview';

/** Keeps the button clear of the help button in the corner. */
const CLEAR_OF_HELP = 'pr-16 sm:pr-16';

interface PanelProps<T> {
  data: T;
  projectId: string;
  canEdit: boolean;
  busy: boolean;
  onDecide: (decision: ReviewDecision) => void;
}

/** A stop: what R-Agent suggests, ticked by a person before it counts. */
export function RunReview({
  runId,
  projectId,
  step,
  claims,
  canEdit,
}: {
  runId: string;
  projectId: string;
  step: ReviewKind;
  claims: RunClaim[];
  canEdit: boolean;
}) {
  const review = useRunReview(runId, step);
  const decide = useDecideRun(runId);
  if (review.isError) return <NetworkError onRetry={() => void review.refetch()} />;
  // A list kept from an earlier visit may hold quotes that were withdrawn since. Tickets are read
  // again while someone works on them (new wording, a ticket made), which must keep their ticks.
  const stale = review.isFetching && !(step === 'review_tickets' && review.isFetchedAfterMount);
  if (!review.data || stale) {
    return (
      <div className="grid gap-3 p-6" aria-busy="true">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }
  const shared = {
    projectId,
    canEdit,
    busy: decide.isPending,
    onDecide: (d: ReviewDecision) => decide.mutate(d),
  };
  const { data } = review;
  if (data.kind === 'review_evidence') return <EvidenceReview data={data} {...shared} />;
  if (data.kind === 'review_insights') return <InsightReview data={data} {...shared} />;
  return (
    <TicketReview
      data={data}
      runId={runId}
      claims={claims}
      {...shared}
      busy={decide.isPending || review.isFetching}
      className={CLEAR_OF_HELP}
    />
  );
}

function useTicks(initial: () => string[]) {
  const [ticked, setTicked] = useState(() => new Set(initial()));
  const set = (ids: string[], on: boolean) =>
    setTicked((old) => {
      const next = new Set(old);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  return { ticked, set };
}

function Actions({
  canEdit,
  busy,
  count,
  onAccept,
  onNone,
}: {
  canEdit: boolean;
  busy: boolean;
  count: number;
  onAccept: () => void;
  onNone: () => void;
}) {
  if (!canEdit)
    return <span className="text-[13px] text-fg-secondary">Editors can answer this.</span>;
  return count > 0 ? (
    <Button trailingIcon={ArrowRight} onClick={onAccept} isLoading={busy} loadingText="Saving…">
      Accept {count} and continue
    </Button>
  ) : (
    <Button
      variant="secondary"
      trailingIcon={ArrowRight}
      onClick={onNone}
      isLoading={busy}
      loadingText="Saving…"
    >
      Continue without any
    </Button>
  );
}

/** "2 quotes from P2": who said it tells apart points several people make. */
function quotesFrom(quotes: ReviewQuote[]): string {
  const who = [...new Set(quotes.map((q) => q.participant).filter(Boolean))];
  return `${plural(quotes.length, 'quote')}${who.length ? ` from ${who.join(', ')}` : ''}`;
}

const GROUP_KIND: Record<ReviewGroup['kind'], string | null> = {
  new: 'New theme',
  existing: 'Your theme',
  none: null,
};

function EvidenceReview({
  data,
  projectId,
  canEdit,
  busy,
  onDecide,
}: PanelProps<EvidenceReviewData>) {
  const all = useMemo(() => data.groups.flatMap((g) => g.observations), [data]);
  const { ticked, set } = useTicks(() => all.map((o) => o.id));
  const kept = all.filter((o) => ticked.has(o.id));
  const send = () =>
    onDecide({
      kind: 'review_evidence',
      observationIds: kept.map((o) => o.id),
      // A new theme is kept when anything in it is.
      themeIds: data.groups.flatMap((g) =>
        g.themeId && g.kind === 'new' && g.observations.some((o) => ticked.has(o.id))
          ? [g.themeId]
          : [],
      ),
    });

  return (
    <>
      <div className="min-h-0 flex-1 px-4 py-5 sm:px-6 lg:overflow-y-auto">
        <h2 className="type-heading-sm text-fg">Review {plural(all.length, 'observation')}</h2>
        <p className="mb-4 max-w-2xl text-sm text-fg-secondary">
          Ticked observations, with their quotes and theme, become part of your research. The rest
          stay as suggestions.
          {all.some((o) => o.accepted) &&
            ' Ones you accepted before are here only for their place in a theme.'}
        </p>
        <div className="flex flex-col gap-3">
          {data.groups.map((g) => {
            const ids = g.observations.map((o) => o.id);
            const on = ids.filter((id) => ticked.has(id)).length;
            return (
              <Card key={g.themeId ?? 'loose'} padding="none" className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 border-b border-border bg-canvas/40 px-4 py-2.5">
                  <Checkbox
                    label={<span className="text-[13px] font-medium">{g.name}</span>}
                    checked={on === ids.length}
                    indeterminate={on > 0 && on < ids.length}
                    onChange={() => set(ids, on < ids.length)}
                    disabled={!canEdit || busy}
                  />
                  {GROUP_KIND[g.kind] && (
                    <Badge tone={g.kind === 'new' ? 'accent' : 'neutral'}>
                      {GROUP_KIND[g.kind]}
                    </Badge>
                  )}
                  <span className="ml-auto text-xs text-fg-secondary">
                    {on} of {ids.length} ticked
                  </span>
                  {g.why && <p className="w-full pl-[26px] text-xs text-fg-secondary">{g.why}</p>}
                </div>
                <div className="divide-y divide-border">
                  {g.observations.map((o) => (
                    <ReviewItem
                      key={o.id}
                      text={o.text}
                      checked={ticked.has(o.id)}
                      onToggle={() => set([o.id], !ticked.has(o.id))}
                      disabled={!canEdit || busy}
                      meta={o.accepted && <Badge>Already accepted</Badge>}
                      evidenceLabel={quotesFrom(o.quotes)}
                    >
                      <Quotes quotes={o.quotes} projectId={projectId} />
                      {o.why && <p className="text-xs text-fg-secondary">{o.why}</p>}
                    </ReviewItem>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
      <ReviewBar className={CLEAR_OF_HELP} summary={`${kept.length} of ${all.length} selected`}>
        <Actions canEdit={canEdit} busy={busy} count={kept.length} onAccept={send} onNone={send} />
      </ReviewBar>
    </>
  );
}

const CONFIDENCE: Record<string, { label: string; tone: 'success' | 'neutral' | 'warning' }> = {
  high: { label: 'High confidence', tone: 'success' },
  medium: { label: 'Medium confidence', tone: 'neutral' },
  low: { label: 'Low confidence', tone: 'warning' },
};

function InsightReview({
  data,
  projectId,
  canEdit,
  busy,
  onDecide,
}: PanelProps<InsightReviewData>) {
  const { ticked, set } = useTicks(() => data.insights.filter((i) => !i.doubt).map((i) => i.id));
  const kept = data.insights.filter((i) => ticked.has(i.id));
  const send = () => onDecide({ kind: 'review_insights', insightIds: kept.map((i) => i.id) });

  return (
    <>
      <div className="min-h-0 flex-1 px-4 py-5 sm:px-6 lg:overflow-y-auto">
        <h2 className="type-heading-sm text-fg">
          Review {plural(data.insights.length, 'insight')}
        </h2>
        <p className="mb-4 max-w-2xl text-sm text-fg-secondary">
          Ticked insights become knowledge and go into the findings page. The rest stay as
          suggestions.
        </p>
        <div className="flex flex-col gap-2">
          {data.insights.map((i) => {
            const confidence = i.confidence ? CONFIDENCE[i.confidence] : undefined;
            const against = i.contradicts.length;
            return (
              <Card
                key={i.id}
                padding="none"
                selected={ticked.has(i.id)}
                className={i.doubt ? 'border-dashed' : undefined}
              >
                <ReviewItem
                  text={i.statement}
                  checked={ticked.has(i.id)}
                  onToggle={() => set([i.id], !ticked.has(i.id))}
                  disabled={!canEdit || busy}
                  startOpen={!!i.doubt}
                  evidenceLabel={
                    i.people > 0
                      ? `${plural(i.supports.length, 'quote')} from ${plural(i.people, 'person', 'people')}`
                      : plural(i.supports.length, 'quote')
                  }
                  meta={
                    <>
                      {i.doubt ? (
                        <Badge tone="warning">
                          <TriangleAlert size={12} aria-hidden="true" />
                          R-Agent doubts this one
                        </Badge>
                      ) : (
                        confidence && <Badge tone={confidence.tone}>{confidence.label}</Badge>
                      )}
                      {i.earlier && <Badge>From before this run</Badge>}
                      <span>
                        {against
                          ? `${plural(against, 'quote pushes', 'quotes push')} back`
                          : 'No quotes push back'}
                      </span>
                    </>
                  }
                >
                  <Quotes quotes={i.supports} projectId={projectId} />
                  <Quotes quotes={i.contradicts} projectId={projectId} title="Pushes back" />
                  {i.doubt && (
                    <p className="text-xs text-fg-secondary">
                      {i.doubt} So it is left unticked. You can still keep it.
                    </p>
                  )}
                </ReviewItem>
              </Card>
            );
          })}
        </div>
      </div>
      <ReviewBar
        className={CLEAR_OF_HELP}
        summary={`${kept.length} of ${data.insights.length} selected`}
      >
        <Actions canEdit={canEdit} busy={busy} count={kept.length} onAccept={send} onNone={send} />
      </ReviewBar>
    </>
  );
}
