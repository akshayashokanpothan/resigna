'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, X } from '@/shared/icons';
import { IconButton } from '@/shared/components/IconButton';
import { SignalLoader } from '@/shared/components/SignalLoader';
import { SignalTrace } from '@/shared/components/SignalTrace';
import { cn } from '@/shared/utils/cn';
import { useAIRun, useAIRunStore, type AIRunStep } from '../hooks/use-ai-run';

/**
 * What the AI is doing while a run streams in, as one compact line: the run,
 * the step it is on and that step's detail, plus a dot per step. The line keeps
 * the same height from "Starting…" to "done", so the cards under it don't jump.
 * "Steps" opens the full list (what it may read, what it reads, how it checks
 * its work, and what waits for review); the list is always there for screen readers.
 * A finished run closes itself after 5 seconds (held, showing "Reading", while the pointer or
 * focus is on the card) or with the close button; a failed run stays until closed.
 */

const AUTO_CLOSE_SECONDS = 5;
/** How long the pill takes to slide in or out; the cards under it move with it. */
const SLIDE_MS = 250;

/**
 * Slides the pill open (the cards under it move down) and closed (they move back up),
 * and keeps the last run on screen while it closes. The bottom padding leaves the
 * same gap under the pill as above it.
 */
export function AIRunSteps({ runKey, className }: { runKey: string; className?: string }) {
  const run = useAIRun(runKey);
  const [held, setHeld] = useState(run);
  const [shown, setShown] = useState(false);
  if (run && run !== held) setHeld(run);

  useEffect(() => {
    if (run) {
      // Mount collapsed, then open on the next frame so the slide plays.
      const frame = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(() => setHeld(undefined), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [run]);

  if (!held) return null;
  const closing = !run;
  return (
    <div
      aria-hidden={closing || undefined}
      inert={closing}
      className={cn(
        'grid transition-[grid-template-rows,opacity,visibility] duration-standard ease-standard motion-reduce:transition-none',
        shown && !closing ? 'grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="@container min-h-0 min-w-0 overflow-hidden pb-3">
        <RunCard runKey={runKey} run={held} className={className} />
      </div>
    </div>
  );
}

function RunCard({
  runKey,
  run,
  className,
}: {
  runKey: string;
  run: NonNullable<ReturnType<typeof useAIRun>>;
  className?: string;
}) {
  const clear = useAIRunStore((s) => s.set);
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState(false);
  const running = run.status === 'running';
  const failed = run.status === 'failed';
  const close = () => clear(runKey, undefined);
  // The line shows the step in progress (or the one that failed), else the last one.
  const current =
    run.steps.find((s) => s.state !== 'done') ?? run.steps[run.steps.length - 1] ?? null;
  const listId = `ai-run-steps-${runKey}`;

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
        'flex flex-col rounded-card border bg-surface-raised',
        failed ? 'border-danger-text' : 'border-accent-border',
        className,
      )}
    >
      <header className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-0.5 py-1 pr-1.5 pl-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {/* The loading logo (signal trace) loops while the run works; the still mark once it stops. */}
          {running ? (
            <SignalTrace size="inherit" decorative className="size-5 shrink-0 text-accent-text" />
          ) : (
            <SignalLoader size="inline" decorative animated={false} />
          )}
          <h3 className="min-w-0 truncate type-label text-fg">
            {run.title}
            <span className="sr-only">
              {running ? ', working' : run.status === 'done' ? ', done' : ', stopped'}
            </span>
          </h3>
          <p
            className="hidden min-w-0 flex-1 items-baseline gap-1.5 truncate type-body-sm @lg:flex"
            aria-hidden="true"
          >
            <span className="text-fg-muted">·</span>
            {failed && run.error ? (
              <span className="truncate text-danger-text">{run.error}</span>
            ) : current ? (
              <>
                <span
                  className={cn(
                    'shrink-0',
                    current.state === 'failed' ? 'text-danger-text' : 'text-fg-secondary',
                  )}
                >
                  {running ? current.label : run.status === 'done' ? 'Done' : 'Stopped'}
                </span>
                {current.detail && <span className="truncate text-fg-muted">{current.detail}</span>}
              </>
            ) : (
              <span className="text-fg-muted">Starting…</span>
            )}
          </p>
        </div>
        <p
          className="order-last flex min-w-0 basis-full items-baseline gap-1.5 truncate pb-1 type-body-sm @lg:hidden"
          aria-hidden="true"
        >
          <span className="text-fg-muted">·</span>
          {failed && run.error ? (
            <span className="truncate text-danger-text">{run.error}</span>
          ) : current ? (
            <>
              <span
                className={cn(
                  'shrink-0',
                  current.state === 'failed' ? 'text-danger-text' : 'text-fg-secondary',
                )}
              >
                {running ? current.label : run.status === 'done' ? 'Done' : 'Stopped'}
              </span>
              {current.detail && <span className="truncate text-fg-muted">{current.detail}</span>}
            </>
          ) : (
            <span className="text-fg-muted">Starting…</span>
          )}
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {running && run.startedAt && (
            <WaitTime key={run.id} startedAt={run.startedAt} estimateMs={run.estimateMs} />
          )}
          <StepDots steps={run.steps} running={running} />
          {run.steps.length > 0 && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((o) => !o)}
              className="flex h-7 shrink-0 items-center gap-1 rounded-control px-2 type-caption text-fg-secondary transition-colors duration-fast ease-standard hover:bg-layer-hover hover:text-fg focus-ring"
            >
              Steps
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={cn('transition-transform', open && 'rotate-180')}
              />
            </button>
          )}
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
        </div>
      </header>
      <ol
        id={listId}
        className={cn(open ? 'flex flex-col gap-2 border-t border-border px-3 py-2.5' : 'sr-only')}
      >
        {run.steps.map((s, i) => (
          <li key={s.id} className="flex gap-2.5">
            <span
              className={cn(
                'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                s.state === 'done' && 'border-transparent bg-success-subtle text-success-text',
                // The loading logo fills the whole spot, so the dots and the signal are visible.
                s.state === 'running' && 'border-transparent text-accent-text',
                s.state === 'failed' && 'border-transparent bg-danger-subtle text-danger-text',
              )}
              aria-hidden="true"
            >
              {s.state === 'done' ? (
                <Check size={10} />
              ) : s.state === 'running' ? (
                <SignalTrace size="inherit" decorative className="size-4" />
              ) : (
                <X size={10} />
              )}
            </span>
            <div className="flex min-w-0 flex-col">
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
        {running && run.steps.length === 0 && <li>Starting…</li>}
      </ol>
      {run.error && <p className="sr-only">{run.error}</p>}
    </section>
  );
}

/** One dot per step: green when done, accent and pulsing while running, red when failed. */
function StepDots({ steps, running }: { steps: AIRunStep[]; running: boolean }) {
  if (steps.length === 0) return null;
  const done = steps.filter((s) => s.state === 'done').length;
  return (
    <span
      className="hidden shrink-0 items-center gap-1 @sm:flex"
      aria-hidden="true"
      title={`${done} of ${steps.length} steps done`}
    >
      {steps.map((s) => (
        <span
          key={s.id}
          className={cn(
            'size-1.5 rounded-full',
            s.state === 'done' && 'bg-success-text',
            s.state === 'running' && 'bg-accent-text',
            s.state === 'running' && running && 'motion-safe:animate-pulse',
            s.state === 'failed' && 'bg-danger-text',
          )}
        />
      ))}
    </span>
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
    <span className="shrink-0 type-caption text-fg-muted tabular-nums" aria-hidden="true">
      {paused ? (
        'Reading'
      ) : (
        <>
          <span className="hidden @sm:inline">Closes in </span>
          {left}s
        </>
      )}
    </span>
  );
}

/** "1:05" style for long waits, "25 s" for short ones. */
export function formatWait(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total} s`;
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return sec ? `${m} min ${sec} s` : `${m} min`;
}

/**
 * Time so far, and how long this kind of run usually takes in this browser
 * (average of the last few). Says so when a run is well past the usual time.
 */
function WaitTime({ startedAt, estimateMs }: { startedAt: number; estimateMs?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = now - startedAt;
  const slow =
    estimateMs !== undefined && elapsed > estimateMs * 1.5 && elapsed - estimateMs > 5000;
  const usual = estimateMs !== undefined ? `usually about ${formatWait(estimateMs)}` : null;
  return (
    <span
      className="shrink-0 type-caption text-fg-muted tabular-nums"
      title={usual ? `This usually takes about ${formatWait(estimateMs!)} here` : undefined}
    >
      {formatWait(elapsed)}
      {usual && (
        <span className={cn('hidden @xl:inline', slow && 'text-warning-text')}>
          {' · '}
          {slow ? `longer than usual (${formatWait(estimateMs!)})` : usual}
        </span>
      )}
    </span>
  );
}
