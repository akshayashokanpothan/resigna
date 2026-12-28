'use client';

import Link from 'next/link';
import { ArrowRight, Lightbulb, Quote, Shapes } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { LogoSymbol } from '@/shared/components/Logo';
import { SignalTrace } from '@/shared/components/SignalTrace';
import { ROUTES } from '@/shared/constants/routes';
import { AskAnswerBody } from './AskAnswerBody';
import type { AgentTurn } from '../hooks/use-agent';

const heading = 'mb-1.5 flex items-center gap-1.5 type-caption font-medium text-fg-secondary';

/** One question and R-Agent's answer, with every quote numbered and linked to its source. */
export function AgentAnswer({ turn, onRetry }: { turn: AgentTurn; onRetry: () => void }) {
  const a = turn.answer;
  const label = (projectId: string) => a?.projectNames[projectId] ?? 'Project';
  const more =
    a &&
    (a.totals.insights > a.found.insights.length ||
      a.totals.themes > a.found.themes.length ||
      a.totals.quotes > a.found.quotes.length);

  return (
    <article aria-label={`Answer: ${turn.question}`} className="flex flex-col gap-3">
      <p className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-card bg-layer-selected px-3.5 py-2 text-sm text-fg">
        {turn.question}
      </p>

      <div className="flex gap-3">
        <LogoSymbol size={20} title="" className="mt-0.5" />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {turn.status === 'thinking' && (
            <p role="status" className="flex items-center gap-2 text-sm text-fg-secondary">
              <SignalTrace size="sm" decorative />
              Searching your research…
            </p>
          )}
          {turn.status === 'error' && (
            <p role="alert" className="text-sm text-fg">
              Couldn’t search just now.{' '}
              <button
                type="button"
                onClick={onRetry}
                className="text-accent-text underline focus-ring"
              >
                Try again
              </button>
            </p>
          )}
          {turn.ask && <AskAnswerBody ask={turn.ask} />}
          {a && (
            <>
              <p className="text-sm leading-6 text-fg">{a.lead}</p>

              {a.steps.length > 0 && (
                <ol
                  aria-label="Next steps"
                  className="flex flex-col overflow-hidden rounded-card border border-border"
                >
                  {a.steps.map((s) => (
                    <li key={s.id} className="border-b border-border last:border-b-0">
                      <Link
                        href={s.href}
                        className="flex h-10 items-center justify-between gap-3 px-3 text-[13px] text-fg transition-colors hover:bg-layer-hover focus-ring-inset"
                      >
                        {s.text}
                        <ArrowRight
                          size={14}
                          className="shrink-0 text-fg-secondary"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ol>
              )}

              {a.found.insights.length > 0 && (
                <section aria-label="Insights">
                  <h3 className={heading}>
                    <Lightbulb size={13} aria-hidden="true" /> Insights
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {a.found.insights.map((i) => (
                      <li key={i.id}>
                        <Link
                          href={`${ROUTES.project(i.projectId, 'insights')}#insight-${i.id}`}
                          className="flex flex-col gap-0.5 rounded-control border border-border px-3 py-2 transition-colors hover:bg-layer-hover focus-ring"
                        >
                          <span className="text-[13px] text-fg">{i.statement}</span>
                          <span className="flex items-center gap-2 text-xs text-fg-secondary">
                            {label(i.projectId)}
                            {i.status === 'draft' && <Badge tone="neutral">Draft</Badge>}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {a.found.themes.length > 0 && (
                <section aria-label="Themes">
                  <h3 className={heading}>
                    <Shapes size={13} aria-hidden="true" /> Themes
                  </h3>
                  <ul className="flex flex-wrap gap-1.5">
                    {a.found.themes.map((t) => (
                      <li key={t.id}>
                        <Link
                          href={`${ROUTES.project(t.projectId, 'themes')}#theme-${t.id}`}
                          className="inline-flex h-7 items-center gap-1.5 rounded-control border border-border px-2.5 text-xs text-fg transition-colors hover:bg-layer-hover focus-ring"
                        >
                          {t.name}
                          <span className="text-fg-secondary">
                            {t.observationCount} · {label(t.projectId)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {a.found.quotes.length > 0 && (
                <section aria-label="Quotes">
                  <h3 className={heading}>
                    <Quote size={13} aria-hidden="true" /> Evidence
                  </h3>
                  <ol className="flex flex-col gap-1.5">
                    {a.found.quotes.map((q, k) => (
                      <li key={q.id}>
                        <Link
                          href={ROUTES.source(q.projectId, q.sourceId, q.id)}
                          className="flex gap-2.5 rounded-control border border-border px-3 py-2 transition-colors hover:bg-layer-hover focus-ring"
                        >
                          <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-xs bg-accent-subtle font-mono text-2xs text-accent-text">
                            {k + 1}
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-[13px] text-fg">“{q.text}”</span>
                            <span className="truncate text-xs text-fg-secondary">
                              {[q.speaker, q.sourceTitle, label(q.projectId)]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {(more || a.intent === 'search') && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-secondary">
                  <span>Resigna Basic · keyword search, no AI model</span>
                  {more && a.words[0] && (
                    <Link
                      href={ROUTES.research(a.words[0])}
                      className="text-accent-text hover:underline focus-ring"
                    >
                      See all in Research
                    </Link>
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
