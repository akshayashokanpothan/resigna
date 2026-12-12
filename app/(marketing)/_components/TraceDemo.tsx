'use client';

import { useState } from 'react';
import { cn } from '@/shared/utils/cn';

interface Quote {
  id: string;
  text: string;
  who: string;
  source: string;
  time: string;
  before: string;
  after: string;
}

const QUOTES: Quote[] = [
  {
    id: 'q1',
    text: 'I clicked through three screens and still did not know if my team had been invited.',
    who: 'P2',
    source: 'Interview 02',
    time: '14:32',
    before: 'Interviewer: What happened after you created the workspace?',
    after: 'Interviewer: Did anything tell you it had worked?',
  },
  {
    id: 'q2',
    text: 'I just wanted a checklist telling me I was done.',
    who: 'P4',
    source: 'Interview 04',
    time: '08:10',
    before: 'Interviewer: What would have made setup easier?',
    after: 'Interviewer: And if the list was longer?',
  },
  {
    id: 'q3',
    text: 'The coupon box was hidden, so I left to search for a code.',
    who: 'P1',
    source: 'Interview 01',
    time: '21:05',
    before: 'Interviewer: Walk me through the payment step.',
    after: 'Interviewer: Did you come back to the checkout?',
  },
  {
    id: 'q4',
    text: 'I did not trust the total until I saw the delivery cost.',
    who: 'P3',
    source: 'Interview 03',
    time: '11:48',
    before: 'Interviewer: What were you checking on this page?',
    after: 'Interviewer: When did that feel clear?',
  },
  {
    id: 'q5',
    text: 'Nobody told me what would happen to my team after I invited them.',
    who: 'P5',
    source: 'Interview 05',
    time: '17:20',
    before: 'Interviewer: Tell me about inviting people.',
    after: 'Interviewer: Who did you ask for help?',
  },
  {
    id: 'q6',
    text: 'Free delivery over a limit made me add things I did not need.',
    who: 'P3',
    source: 'Interview 03',
    time: '26:12',
    before: 'Interviewer: How do you decide what goes in the basket?',
    after: 'Interviewer: Did you regret any of it?',
  },
];

const INSIGHTS = [
  {
    id: 'i1',
    theme: 'Setup progress',
    text: 'New admins abandon setup when they cannot see what happens next.',
    quotes: ['q1', 'q2', 'q5'],
  },
  {
    id: 'i2',
    theme: 'Checkout trust',
    text: 'Shoppers pause at checkout until the full cost is visible.',
    quotes: ['q3', 'q4'],
  },
  {
    id: 'i3',
    theme: 'Basket size',
    text: 'Delivery thresholds push people to buy more than they planned.',
    quotes: ['q6', 'q4'],
  },
] as const;

/** Interactive example: pick an insight to light up its quotes, open a quote to read it in context. */
export function TraceDemo() {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const insight = INSIGHTS[active] ?? INSIGHTS[0];
  const supporting = new Set<string>(insight.quotes);
  const opened = QUOTES.find((q) => q.id === open) ?? null;

  const pick = (i: number) => {
    setActive(i);
    setOpen(null);
  };

  return (
    <div className="grid gap-6 rounded-card border border-border bg-surface p-5 md:grid-cols-[1fr_1.35fr] md:p-7">
      <div role="group" aria-label="Insights" className="space-y-3">
        <p className="font-mono text-xs text-fg-secondary">INSIGHTS · pick one</p>
        {INSIGHTS.map((ins, i) => (
          <button
            key={ins.id}
            type="button"
            aria-pressed={i === active}
            onClick={() => pick(i)}
            onMouseEnter={() => (i === active ? undefined : pick(i))}
            className={cn(
              'focus-ring block w-full rounded-card border p-4 text-left transition-colors',
              i === active
                ? 'border-accent-border bg-accent-subtle'
                : 'border-border bg-surface-raised hover:border-accent-border',
            )}
          >
            <span className="font-mono text-[11px] uppercase tracking-wide text-accent-text">
              {ins.theme}
            </span>
            <span className="mt-1.5 block text-[15px] font-medium leading-snug">{ins.text}</span>
            <span className="mt-2 block font-mono text-xs text-fg-secondary">
              {ins.quotes.length} quotes
            </span>
          </button>
        ))}
      </div>

      <div>
        <p className="font-mono text-xs text-fg-secondary" aria-live="polite">
          {supporting.size} QUOTES SUPPORT THIS INSIGHT · open one to read it in context
        </p>
        <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {QUOTES.map((q) => {
            const on = supporting.has(q.id);
            return (
              <li key={q.id}>
                <button
                  type="button"
                  onClick={() => setOpen(open === q.id ? null : q.id)}
                  aria-expanded={open === q.id}
                  className={cn(
                    'focus-ring h-full w-full rounded-control border p-3.5 text-left transition-all duration-300',
                    on ? 'mk-trace-on' : 'border-border bg-surface-raised opacity-40',
                    open === q.id && 'ring-1 ring-accent',
                  )}
                >
                  <span className="block text-[13px] leading-5">“{q.text}”</span>
                  <span className="mt-2 block font-mono text-[11px] text-fg-secondary">
                    {q.who} · {q.source} · {q.time}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div
          className={cn(
            'mt-3 overflow-hidden rounded-control border border-border bg-canvas transition-all duration-300',
            opened ? 'max-h-48 p-4 opacity-100' : 'max-h-0 border-transparent p-0 opacity-0',
          )}
          aria-hidden={!opened}
        >
          {opened ? (
            <div className="space-y-1.5 text-[13px] leading-5 text-fg-secondary">
              <p className="font-mono text-[11px] uppercase text-accent-text">
                Source · {opened.source} · {opened.time}
              </p>
              <p>{opened.before}</p>
              <p className="rounded-control border-l-2 border-accent bg-accent-subtle px-2 py-1 text-fg">
                {opened.who}: {opened.text}
              </p>
              <p>{opened.after}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
