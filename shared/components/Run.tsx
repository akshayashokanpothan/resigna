import { Check, CircleDashed, Hand, Minus, TriangleAlert } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';
import { Badge } from './Badge';
import { SignalTrace } from './SignalTrace';

/*
 * Run: the pieces for work R-Agent does over several steps.
 *   RunStatus   the state of the whole run, as a badge
 *   RunSteps    the steps of a run, with the one it is on
 *   PlanList    the same steps before the run starts
 *   ReviewBar   the bar under a list a person ticks through
 *   RunMeter    how much of a limit is used
 * A hand always means "stops for a person", on every one of them.
 */

export type RunState = 'working' | 'waiting' | 'paused' | 'finished' | 'stopped' | 'failed';

const RUN_STATE: Record<
  RunState,
  { label: string; tone: 'accent' | 'warning' | 'neutral' | 'success' | 'danger' }
> = {
  working: { label: 'Working', tone: 'accent' },
  waiting: { label: 'Waiting for you', tone: 'warning' },
  paused: { label: 'Paused', tone: 'neutral' },
  finished: { label: 'Finished', tone: 'success' },
  stopped: { label: 'Stopped', tone: 'neutral' },
  failed: { label: 'Needs a retry', tone: 'danger' },
};

export function RunStatus({ state, className }: { state: RunState; className?: string }) {
  const { label, tone } = RUN_STATE[state];
  return (
    <Badge tone={tone} dot className={className}>
      {label}
    </Badge>
  );
}

export type RunStepState = 'todo' | 'running' | 'waiting' | 'done' | 'skipped' | 'failed';

const STEP_WORDS: Record<RunStepState, string> = {
  todo: 'Not started',
  running: 'Working on it',
  waiting: 'Waiting for you',
  done: 'Done',
  skipped: 'Skipped',
  failed: 'Failed',
};

/** The mark in front of a step. `person` is a step where the run stops for someone. */
export function RunStepIcon({ state, person }: { state: RunStepState; person?: boolean }) {
  return (
    <span
      className={cn(
        'relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full',
        state === 'done' && 'bg-success-subtle text-success-text',
        state === 'running' && 'text-accent-text',
        state === 'waiting' && 'bg-warning-subtle text-warning-text',
        state === 'failed' && 'bg-danger-subtle text-danger-text',
        (state === 'todo' || state === 'skipped') && 'border border-border text-fg-secondary',
      )}
    >
      <span className="sr-only">{STEP_WORDS[state]}</span>
      {state === 'done' && <Check size={12} aria-hidden="true" />}
      {state === 'running' && <SignalTrace size="sm" decorative />}
      {state === 'failed' && <TriangleAlert size={11} aria-hidden="true" />}
      {state === 'skipped' && <Minus size={11} aria-hidden="true" />}
      {(state === 'waiting' || (state === 'todo' && person)) && (
        <Hand size={11} aria-hidden="true" />
      )}
      {state === 'todo' && !person && (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-border-strong" />
      )}
    </span>
  );
}

export interface RunStepItem {
  id: string;
  title: string;
  state: RunStepState;
  /** What came out of it, or what it is doing. */
  detail?: string | null;
  /** Who does it: an engine name, "Rules" or "You". */
  by?: string;
  person?: boolean;
}

export function RunSteps({
  steps,
  currentId,
  label = 'Steps',
  className,
}: {
  steps: RunStepItem[];
  currentId?: string | null;
  label?: string;
  className?: string;
}) {
  return (
    <ol aria-label={label} className={cn('flex flex-col', className)}>
      {steps.map((s, i) => (
        <li
          key={s.id}
          aria-current={s.id === currentId ? 'step' : undefined}
          className={cn(
            'relative flex gap-2.5 rounded-control p-2',
            s.id === currentId && 'bg-layer-selected',
          )}
        >
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className="absolute top-7 -bottom-2 left-[17px] w-px bg-border"
            />
          )}
          <RunStepIcon state={s.state} person={s.person} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span
              className={cn(
                'text-[13px]',
                s.state === 'todo' || s.state === 'skipped' ? 'text-fg-secondary' : 'text-fg',
              )}
            >
              {s.title}
            </span>
            {s.detail && (
              <span
                className={cn(
                  'text-xs',
                  s.state === 'waiting'
                    ? 'text-warning-text'
                    : s.state === 'failed'
                      ? 'text-danger-text'
                      : 'text-fg-secondary',
                )}
              >
                {s.detail}
              </span>
            )}
          </span>
          {s.by && <span className="mt-0.5 shrink-0 text-xs text-fg-secondary">{s.by}</span>}
        </li>
      ))}
    </ol>
  );
}

export interface PlanItem {
  id: string;
  title: string;
  note?: string;
  by: string;
  /** The run stops here for a person. */
  person?: boolean;
}

export function PlanList({ items, label = 'Plan' }: { items: PlanItem[]; label?: string }) {
  return (
    <ol
      aria-label={label}
      className="divide-y divide-border overflow-hidden rounded-card border border-border"
    >
      {items.map((x, i) => (
        <li
          key={x.id}
          className={cn(
            'flex min-h-[46px] items-center gap-3 px-3.5 py-2',
            x.person && 'bg-warning-subtle',
          )}
        >
          <span aria-hidden="true" className="w-4 text-right font-mono text-xs text-fg-secondary">
            {i + 1}
          </span>
          {x.person ? (
            <Hand size={15} className="shrink-0 text-warning-text" aria-hidden="true" />
          ) : (
            <CircleDashed size={15} className="shrink-0 text-fg-secondary" aria-hidden="true" />
          )}
          <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
            <span className="shrink-0 text-[13px] text-fg">{x.title}</span>
            {x.note && <span className="min-w-0 text-xs text-fg-secondary">{x.note}</span>}
          </span>
          <Badge tone={x.person ? 'warning' : 'neutral'}>{x.person ? 'Waits for you' : x.by}</Badge>
        </li>
      ))}
    </ol>
  );
}

/** Sticks under a list a person ticks through: what is ticked, and the one button that goes on. */
export function ReviewBar({
  summary,
  children,
  className,
}: {
  summary: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-surface px-4 py-3 sm:px-6',
        className,
      )}
    >
      <span role="status" className="mr-auto text-[13px] text-fg-secondary">
        {summary}
      </span>
      {children}
    </div>
  );
}

export function RunMeter({
  label,
  value,
  max,
  text,
}: {
  label: string;
  value: number;
  max: number;
  /** The numbers in words, e.g. "$0.01 of $0.60". */
  text: string;
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1.5 py-1.5 text-[13px]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-fg-secondary">{label}</span>
        <span className="text-fg">{text}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-valuetext={text}
        className="h-1 overflow-hidden rounded-pill bg-layer-selected"
      >
        <div
          className="h-full rounded-pill bg-accent transition-[width] duration-base"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
