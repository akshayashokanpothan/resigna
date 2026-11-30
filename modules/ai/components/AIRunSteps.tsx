'use client';

import { useEffect, useState } from 'react';
import { Check, Circle, X } from 'lucide-react';
import { IconButton } from '@/shared/components/IconButton';
import { SignalLoader } from '@/shared/components/SignalLoader';
import { SignalTrace } from '@/shared/components/SignalTrace';
import { cn } from '@/shared/utils/cn';
import { useAIRun, useAIRunStore } from '../hooks/use-ai-run';

/**
 * What the AI is doing, step by step, while a run streams in: what it may
 * read, what it reads, how it checks its work, and what waits for review.
 * A finished run closes itself after 5 seconds (held, showing "Reading", while the pointer or
 * focus is on the card) or with the close button; a failed run stays until closed.
 */

const AUTO_CLOSE_SECONDS = 5;
export function AIRunSteps({ runKey, className }: { runKey: string; className?: string }) {
  const run = useAIRun(runKey);
  const clear = useAIRunStore((s) => s.set);
  const [paused, setPaused] = useState(false);
  if (!run) return null;
  const running = run.status === 'running';
  const close = () => clear(runKey, undefined);

  return (
    <section
      aria-label="AI progress"
      aria-live="polite"
      aria-busy={running}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      className={cn(
        'flex flex-col gap-3 rounded-card border bg-surface-raised p-3',
        run.status === 'failed' ? 'border-danger-text' : 'border-accent-border',
        className,
      )}
    >
      <header className="flex items-center gap-2">
        {/* Fragments → signal while the run works; the resolved mark once it stops. */}
        <SignalLoader size="inline" decorative animated={running} />
        <h3 className="min-w-0 flex-1 type-label text-fg">
          {run.title}{' '}
          <span className="ml-1 font-normal text-fg-secondary">
            {running ? '· working…' : run.status === 'done' ? '· done' : '· stopped'}
          </span>
        </h3>
        {run.status === 'done' && <AutoClose key={run.id} paused={paused} onClose={close} />}
        {!running && (
          <IconButton
            icon={X}
            size="sm"
            label="Close AI progress"
            tooltipSide="left"
            onClick={close}
          />
        )}
      </header>
      <ol className="flex flex-col gap-2.5">
        {run.steps.map((s, i) => (
          <li key={s.id} className="flex gap-2.5">
            <span
              className={cn(
                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border',
                s.state === 'done' && 'border-transparent bg-success-subtle text-success-text',
                s.state === 'running' && 'border-accent-border text-accent-text',
                s.state === 'failed' && 'border-transparent bg-danger-subtle text-danger-text',
              )}
              aria-hidden="true"
            >
              {s.state === 'done' ? (
                <Check size={12} />
              ) : s.state === 'running' ? (
                <SignalTrace size="inherit" decorative className="size-3" />
              ) : (
                <X size={12} />
              )}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="type-body-sm text-fg">
                <span className="sr-only">
                  Step {i + 1}, {s.state === 'running' ? 'in progress' : s.state}:{' '}
                </span>
                {s.label}
              </span>
              {s.detail && <span className="type-caption text-fg-secondary">{s.detail}</span>}
            </div>
          </li>
        ))}
        {running && run.steps.length === 0 && (
          <li className="flex gap-2.5 text-fg-muted">
            <span
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center"
              aria-hidden="true"
            >
              <Circle size={10} />
            </span>
            <span className="type-body-sm">Starting…</span>
          </li>
        )}
      </ol>
      {run.error && <p className="type-body-sm text-danger-text">{run.error}</p>}
    </section>
  );
}

/** "Closes in 5s", counting down ("Reading" while held); calls onClose at zero. */
function AutoClose({ paused, onClose }: { paused: boolean; onClose: () => void }) {
  const [left, setLeft] = useState(AUTO_CLOSE_SECONDS);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(timer);
  }, [paused]);
  useEffect(() => {
    if (left === 0) onClose();
  }, [left, onClose]);
  return (
    <span className="shrink-0 type-caption text-fg-muted" aria-hidden="true">
      {paused ? 'Reading' : `Closes in ${left}s`}
    </span>
  );
}
