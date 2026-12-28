'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SearchX, ThumbsDown, ThumbsUp } from '@/shared/icons';
import type { AskCitation, AskResult } from '@/modules/ai/ask/ask.types';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { sendAskFeedback } from '../hooks/use-agent';

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** One cited quote: number, the verbatim words from the database, who said it, and a link to the exact place. */
function Quote({ c, num, id }: { c: AskCitation; num?: number; id?: string }) {
  return (
    <li id={id}>
      <Link
        href={ROUTES.source(c.projectId, c.sourceId, c.id)}
        className="flex gap-2.5 rounded-control border border-border px-3 py-2 transition-colors hover:bg-layer-hover focus-ring"
      >
        {num !== undefined && (
          <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-xs bg-accent-subtle font-mono text-2xs text-accent-text">
            {num}
          </span>
        )}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[13px] text-fg">“{c.text}”</span>
          <span className="truncate text-xs text-fg-secondary">
            {[c.participant, c.sourceTitle].filter(Boolean).join(' · ')}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Ask your research: a cited answer, cited results, or "Not enough evidence". */
export function AskAnswerBody({ ask }: { ask: AskResult }) {
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [wrong, setWrong] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  // Quote numbers follow the order they first appear in the answer.
  const order = [
    ...new Set([
      ...(ask.sentences?.flatMap((s) => s.evidenceIds) ?? []),
      ...ask.groups.flatMap((g) => g.quoteIds),
    ]),
  ];
  const numberOf = new Map(order.map((id, i) => [id, i + 1]));

  const rate = (value: 'up' | 'down', wrongCitation = wrong) => {
    const next = feedback === value && !wrongCitation ? null : value;
    setFeedback(next);
    void sendAskFeedback(ask.messageId, next, wrongCitation);
  };

  if (ask.verdict === 'insufficient') {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-sm font-medium text-fg">
          <SearchX size={16} className="text-fg-secondary" aria-hidden="true" />
          Not enough evidence to answer this yet.
        </p>
        {ask.hint && <p className="text-sm leading-6 text-fg-secondary">{ask.hint}</p>}
        {ask.closest.length > 0 && (
          <section aria-label="Closest quotes">
            <h3 className="mb-1.5 type-caption font-medium text-fg-secondary">
              Closest, but not an answer
            </h3>
            <ol className="flex flex-col gap-1.5">
              {ask.closest.map((id) => {
                const c = ask.citations[id];
                return c ? <Quote key={id} c={c} /> : null;
              })}
            </ol>
          </section>
        )}
        <p className="text-xs text-fg-secondary">
          {ask.engine} · answers need 3 accepted quotes from 2 sources
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {ask.notice && <p className="text-xs text-fg-secondary">{ask.notice}</p>}
      {ask.sentences ? (
        <p className="text-sm leading-6 text-fg">
          {ask.sentences.map((s, i) => (
            <span key={i}>
              {s.text}
              {s.evidenceIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`Quote ${numberOf.get(id)}`}
                  aria-expanded={open === id}
                  onClick={() => {
                    setOpen(open === id ? null : id);
                    document.getElementById(`ask-${ask.messageId}-${id}`)?.scrollIntoView({
                      block: 'nearest',
                    });
                  }}
                  className={cn(
                    'mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-xs px-1 align-super',
                    'bg-accent-subtle font-mono text-2xs text-accent-text focus-ring',
                    open === id && 'bg-accent text-on-accent',
                  )}
                >
                  {numberOf.get(id)}
                </button>
              ))}{' '}
            </span>
          ))}
        </p>
      ) : (
        <p className="text-sm leading-6 text-fg">
          {n(ask.counts.quotes, 'accepted quote')} from {n(ask.counts.sources, 'source')} mention
          this. Here they are, grouped by source.
        </p>
      )}

      {ask.sentences && (
        <p className="text-xs text-fg-secondary">
          Based on {n(ask.counts.quotes, 'quote')} from {n(ask.counts.sources, 'source')}.
        </p>
      )}

      <section aria-label="Evidence" className="flex flex-col gap-3">
        {ask.groups.map((g) => (
          <div key={g.sourceId}>
            <h3 className="mb-1.5 type-caption font-medium text-fg-secondary">{g.sourceTitle}</h3>
            <ol className="flex flex-col gap-1.5">
              {g.quoteIds.map((id) => {
                const c = ask.citations[id];
                return c ? (
                  <Quote key={id} c={c} num={numberOf.get(id)} id={`ask-${ask.messageId}-${id}`} />
                ) : null;
              })}
            </ol>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-secondary">
        <span>
          {ask.engine}
          {ask.sentences ? '' : ' · cited results, no written answer'}
        </span>
        {ask.messageId && (
          <span
            className="ml-auto flex items-center gap-1"
            role="group"
            aria-label="Was this useful?"
          >
            <button
              type="button"
              aria-label="Useful"
              aria-pressed={feedback === 'up'}
              onClick={() => rate('up', false)}
              className={cn(
                'rounded-control p-1 hover:bg-layer-hover focus-ring',
                feedback === 'up' && 'text-accent-text',
              )}
            >
              <ThumbsUp size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Not useful"
              aria-pressed={feedback === 'down'}
              onClick={() => rate('down')}
              className={cn(
                'rounded-control p-1 hover:bg-layer-hover focus-ring',
                feedback === 'down' && 'text-accent-text',
              )}
            >
              <ThumbsDown size={14} aria-hidden="true" />
            </button>
            {feedback === 'down' && (
              <label className="ml-1 flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={wrong}
                  onChange={(e) => {
                    setWrong(e.target.checked);
                    rate('down', e.target.checked);
                  }}
                />
                A quote doesn’t support its sentence
              </label>
            )}
          </span>
        )}
      </div>
    </div>
  );
}
