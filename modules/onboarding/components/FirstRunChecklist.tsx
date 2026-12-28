'use client';

import Link from 'next/link';
import { ArrowRight, Check, X } from '@/shared/icons';
import { buttonVariants } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { cn } from '@/shared/utils/cn';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import type { FirstRunStep } from '../domain/first-run.domain';

interface FirstRunChecklistProps {
  steps: FirstRunStep[];
  done: number;
  total: number;
  onHide: () => void;
}

/**
 * Getting started: seven real actions from a first project to a shared
 * finding. Ticks come from the data, so doing the work anywhere in the app
 * checks the step off. Never tied to a plan.
 */
export function FirstRunChecklist({ steps, done, total, onHide }: FirstRunChecklistProps) {
  const openCreate = useProjectDialogStore((s) => s.openCreate);
  const nextId = steps.find((s) => !s.done)?.id;

  return (
    <Card
      aria-labelledby="first-run-title"
      role="region"
      padding="none"
      className="overflow-hidden"
      data-tour="home-guide"
    >
      <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id="first-run-title" className="type-label text-fg">
            Getting started
          </h3>
          <p className="text-xs text-fg-secondary">
            Seven steps from a first project to a finding you can share.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-xs text-fg-secondary tabular-nums">
            {done} of {total}
          </span>
          <button
            type="button"
            onClick={onHide}
            aria-label="Hide getting started"
            title="Hide getting started"
            className="inline-flex size-7 items-center justify-center rounded-control text-fg-muted transition-colors hover:bg-layer-hover hover:text-fg focus-ring"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Getting started progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="mx-5 h-1 overflow-hidden rounded-full bg-layer-hover"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-base ease-standard"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </div>

      <ol className="mt-2 flex flex-col pb-2">
        {steps.map((s, i) => {
          const isNext = s.id === nextId;
          return (
            <li
              key={s.id}
              aria-current={isNext ? 'step' : undefined}
              className={cn('flex items-center gap-3 px-5 py-2.5', isNext && 'bg-accent-subtle')}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium',
                  s.done
                    ? 'border-transparent bg-accent text-on-accent'
                    : isNext
                      ? 'border-accent-border text-accent-text'
                      : 'border-border-strong text-fg-muted',
                )}
              >
                {s.done ? <Check size={12} strokeWidth={3} /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-[13px]',
                    s.done ? 'text-fg-secondary line-through decoration-fg-muted' : 'text-fg',
                  )}
                >
                  {s.title}
                  {s.done && <span className="sr-only"> (done)</span>}
                </p>
                {!s.done && <p className="truncate text-xs text-fg-secondary">{s.description}</p>}
              </div>
              {!s.done &&
                (s.href ? (
                  <Link
                    href={s.href}
                    data-tour={isNext ? 'home-doit' : undefined}
                    className={buttonVariants({
                      variant: isNext ? 'primary' : 'secondary',
                      size: 'sm',
                    })}
                  >
                    Do it
                    <ArrowRight aria-hidden="true" />
                    <span className="sr-only">: {s.action}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={openCreate}
                    data-tour={isNext ? 'home-doit' : undefined}
                    className={buttonVariants({
                      variant: isNext ? 'primary' : 'secondary',
                      size: 'sm',
                    })}
                  >
                    Do it
                    <ArrowRight aria-hidden="true" />
                    <span className="sr-only">: {s.action}</span>
                  </button>
                ))}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
