'use client';

import Link from 'next/link';
import { Check, ListChecks, Minus, Newspaper, Pencil, TriangleAlert } from '@/shared/icons';
import { STAGE_LABEL } from '@/modules/actions';
import { Badge } from '@/shared/components/Badge';
import { Card } from '@/shared/components/Card';
import { plural, settleClaims } from '../../domain/run.domain';
import { useRunTickets } from '../../hooks/use-runs';
import type { RunDetail, SelfCheck } from '../../types/run.types';
import { ClaimCard } from './ClaimCard';

const RESULT: Record<SelfCheck['result'], { icon: typeof Check; className: string; word: string }> =
  {
    ok: { icon: Check, className: 'text-success-text', word: 'Fine' },
    fixed: { icon: Pencil, className: 'text-warning-text', word: 'Fixed' },
    attention: { icon: TriangleAlert, className: 'text-danger-text', word: 'Look at this' },
    skipped: { icon: Minus, className: 'text-fg-secondary', word: 'Not checked' },
  };

/** What a finished run leaves behind. */
export function RunResult({ run, canEdit }: { run: RunDetail; canEdit: boolean }) {
  const { page } = run.summary;
  const claims = run.claims.filter((c) => c.status === 'open');
  const checks = settleClaims(run.summary.checks ?? [], run.claims);
  const { data: tickets = [] } = useRunTickets(run.summary.ticketIds ?? []);
  const attention = checks.some((c) => c.result === 'attention');
  if (!page || !run.findingsPageId) {
    return (
      <div>
        <h2 className="type-heading-sm text-fg">
          {page ? 'The findings page was deleted' : 'This run made no findings page'}
        </h2>
        <p className="max-w-2xl text-sm text-fg-secondary">
          {page
            ? 'The insights you accepted are still in the project.'
            : 'No accepted insight rests on this study yet. What you kept is in the project, and you can run it again after more interviews.'}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="type-heading-sm text-fg">
          {attention
            ? 'Your findings page is ready, with something to look at'
            : 'Your findings page is ready to read'}
        </h2>
        <p className="max-w-2xl text-sm text-fg-secondary">
          It holds {plural(page.insights, 'insight')} you accepted, from{' '}
          {plural(page.interviews, 'interview')}. It is a draft: only a person can publish it.
        </p>
      </div>
      <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
        <Card padding="sm">
          <Newspaper size={16} className="mb-2 text-accent-text" aria-hidden="true" />
          <p className="text-sm font-medium text-fg">{page.title}</p>
          <p className="mt-0.5 mb-3 text-xs text-fg-secondary">
            Findings page · {plural(page.insights, 'insight')} · {plural(page.quotes, 'quote')}
          </p>
          <Badge>Draft</Badge>
        </Card>
        {tickets.length > 0 && (
          <Card padding="sm">
            <ListChecks size={16} className="mb-2 text-accent-text" aria-hidden="true" />
            <p className="text-sm font-medium text-fg">
              {plural(tickets.length, 'ticket')} in Linear
            </p>
            <ul className="mt-2 flex flex-col gap-2 text-xs">
              {tickets.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <Link
                    href={t.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-w-0 items-center gap-2 text-fg hover:underline focus-ring"
                  >
                    <span className="shrink-0 font-mono text-accent-text">{t.identifier}</span>
                    <span className="truncate">{t.title}</span>
                  </Link>
                  <Badge className="ml-auto shrink-0">{STAGE_LABEL[t.stage]}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      {checks.length > 0 && (
        <section aria-label="R-Agent checked its own work">
          <h2 className="mb-2 text-xs font-medium text-fg-secondary">
            R-Agent checked its own work
          </h2>
          <ul className="divide-y divide-border rounded-card border border-border">
            {checks.map((c) => {
              const { icon: Icon, className, word } = RESULT[c.result];
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3.5 py-2.5 text-[13px]"
                >
                  <Icon size={15} className={className} aria-hidden="true" />
                  <span className="sr-only">{word}:</span>
                  <span className="text-fg">{c.label}</span>
                  <span className="ml-auto text-xs text-fg-secondary">{c.detail}</span>
                  {c.id === 'claims' && claims.length > 0 && (
                    <div className="mt-2 mb-1 flex w-full flex-col gap-2 pl-[27px]">
                      {claims.map((claim) => (
                        <ClaimCard
                          key={claim.insightId}
                          runId={run.id}
                          projectId={run.projectId}
                          claim={claim}
                          canEdit={canEdit}
                        />
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
