'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Send, TriangleAlert } from '@/shared/icons';
import { useLinearTeams } from '@/modules/actions';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Checkbox, Switch } from '@/shared/components/Choice';
import { Field } from '@/shared/components/Field';
import { Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { ReviewBar } from '@/shared/components/Run';
import { ROUTES } from '@/shared/constants/routes';
import { MAX_TICKETS, plural } from '../../domain/run.domain';
import type {
  ReviewDecision,
  ReviewTicket,
  RunClaim,
  TicketReviewData,
} from '../../types/run.types';
import { ClaimCard } from './ClaimCard';
import { TicketPreview } from './TicketPreview';

/** Ticked when the stop opens: the strongest few, so nobody floods a team by accident. */
const TICKED_AT_FIRST = 3;

const about = (t: ReviewTicket) =>
  [
    t.confidence && `${t.confidence[0]!.toUpperCase()}${t.confidence.slice(1)} confidence`,
    plural(t.quotes, 'quote'),
    t.contradicting && plural(t.contradicting, 'pushes back', 'push back'),
  ]
    .filter(Boolean)
    .join(' · ');

/** The last stop: which insights go to Linear, with the exact text, sent by the person. */
export function TicketReview({
  data,
  runId,
  projectId,
  claims,
  canEdit,
  busy,
  onDecide,
  className,
}: {
  data: TicketReviewData;
  runId: string;
  projectId: string;
  claims: RunClaim[];
  canEdit: boolean;
  busy: boolean;
  onDecide: (decision: ReviewDecision) => void;
  className?: string;
}) {
  const open = new Map(claims.filter((c) => c.status === 'open').map((c) => [c.insightId, c]));
  const [ticked, setTicked] = useState(
    () =>
      new Set(
        data.tickets
          .map((t) => t.insightId)
          .filter((id) => !open.has(id))
          .slice(0, TICKED_AT_FIRST),
      ),
  );
  const [shownId, setShownId] = useState<string | null>(null);
  const [fixingId, setFixingId] = useState<string | null>(null);
  const [withQuotes, setWithQuotes] = useState(false);
  const [team, setTeam] = useState('');
  const teams = useLinearTeams(canEdit);
  const teamId = team || (teams.data?.length === 1 ? teams.data[0]!.id : '');

  const textOf = (t: ReviewTicket) => (withQuotes ? (t.withQuotes ?? t.plain) : t.plain);
  const chosen = data.tickets.filter((t) => ticked.has(t.insightId));
  const shown = data.tickets.find((t) => t.insightId === shownId) ?? chosen[0] ?? data.tickets[0];
  const tick = (id: string, on: boolean) => {
    setTicked((old) => {
      const next = new Set(old);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    if (on) setShownId(id);
  };
  const decide = (tickets: ReviewTicket[]) =>
    onDecide({
      kind: 'review_tickets',
      teamId,
      includeQuotes: withQuotes,
      tickets: tickets.map((t) => ({ insightId: t.insightId, ...textOf(t) })),
    });

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:overflow-y-auto">
          <h2 className="type-heading-sm text-fg">Create these tickets in Linear?</h2>
          <p className="mb-4 text-sm text-fg-secondary">
            This leaves Resigna. Nothing is sent until you press Create.
          </p>
          <ul className="flex flex-col gap-2">
            {data.tickets.map((t) => {
              const claim = open.get(t.insightId);
              const on = ticked.has(t.insightId);
              return (
                <li key={t.insightId}>
                  <Card
                    padding="none"
                    selected={on}
                    className={claim ? 'border-dashed px-4 py-3' : 'px-4 py-3'}
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        className="min-w-0 flex-1"
                        label={t.statement}
                        checked={on}
                        onChange={() => tick(t.insightId, !on)}
                        disabled={!canEdit || busy || (!on && chosen.length >= MAX_TICKETS)}
                      />
                      {shown === t ? (
                        <Badge tone="accent">Shown</Badge>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => setShownId(t.insightId)}>
                          Show<span className="sr-only"> the ticket for {t.statement}</span>
                        </Button>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-[26px] text-xs text-fg-secondary">
                      {claim && (
                        <Badge tone="warning">
                          <TriangleAlert size={12} aria-hidden="true" />
                          Says more than its quotes
                        </Badge>
                      )}
                      <span>{about(t)}</span>
                      {claim && (
                        <button
                          type="button"
                          className="inline-flex min-h-6 items-center rounded-xs text-accent-text hover:underline focus-ring"
                          aria-expanded={fixingId === t.insightId}
                          onClick={() => setFixingId(fixingId === t.insightId ? null : t.insightId)}
                        >
                          Fix wording
                        </button>
                      )}
                    </div>
                    {claim && fixingId === t.insightId && (
                      <div className="mt-2 pl-[26px]">
                        <ClaimCard
                          runId={runId}
                          projectId={projectId}
                          claim={claim}
                          canEdit={canEdit}
                          onAnswered={() => {
                            setFixingId(null);
                            if (chosen.length < MAX_TICKETS) tick(t.insightId, true);
                          }}
                        />
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
          {canEdit && (
            <div className="mt-5 flex max-w-xl flex-col gap-4">
              {teams.isError ? (
                <Notification
                  tone="warning"
                  title="Linear could not be reached"
                  action={
                    <Link
                      href={ROUTES.settingsSection('integrations')}
                      className="text-sm text-accent-text hover:underline focus-ring"
                    >
                      Open Integrations
                    </Link>
                  }
                >
                  {teams.error.message}
                </Notification>
              ) : (
                <Field label="Linear team" id="run-ticket-team">
                  <Select
                    value={teamId}
                    onChange={(e) => setTeam(e.target.value)}
                    disabled={!teams.data || busy}
                  >
                    <option value="">{teams.data ? 'Choose a team' : 'Loading teams…'}</option>
                    {(teams.data ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.key})
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <Switch
                label="Include up to three supporting quotes"
                description="Off at first, because quotes can identify someone and Linear is outside Resigna. Only quotes with full consent are ever included."
                checked={withQuotes}
                onCheckedChange={setWithQuotes}
                disabled={busy}
              />
            </div>
          )}
        </div>
        {shown && (
          <section
            aria-label="Exactly what Linear will get"
            className="shrink-0 border-t border-border px-4 py-5 lg:w-[360px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
          >
            <h3 className="mb-2 text-xs font-medium text-fg-secondary">
              Exactly what Linear will get
            </h3>
            <TicketPreview ticket={textOf(shown)} />
          </section>
        )}
      </div>
      <ReviewBar
        className={className}
        summary={`${chosen.length} of ${data.tickets.length} selected`}
      >
        {canEdit ? (
          <>
            <Button variant="ghost" onClick={() => decide([])} disabled={busy}>
              Skip tickets
            </Button>
            <Button
              leadingIcon={Send}
              onClick={() => decide(chosen)}
              disabled={chosen.length === 0 || !teamId}
              isLoading={busy}
              loadingText="Working…"
            >
              Create {plural(chosen.length, 'ticket')}
            </Button>
          </>
        ) : (
          <span className="text-[13px] text-fg-secondary">Editors can answer this.</span>
        )}
      </ReviewBar>
    </>
  );
}
