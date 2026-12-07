'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import { BRIEF_STEPS, isBriefEmpty, missingSteps, stepFilled } from '../domain/brief.domain';
import type { BriefDraft } from '../types/brief.types';
import { BriefSkipNotice } from './BriefSkipNotice';
import { BriefStepFields } from './BriefStepFields';
import { BriefSummary } from './BriefSummary';

const WHY: Record<(typeof BRIEF_STEPS)[number]['id'], string> = {
  questions: 'Clear questions let the agent pick out the evidence that answers them.',
  decision: 'Knowing what you will decide tells the agent what is worth surfacing.',
  goal: 'The goal shapes what counts as a useful finding.',
  process: 'Methods and participants help the agent read each source in context.',
  assumptions: 'Stating what you believe lets the agent check it, for and against.',
  context: 'Optional. Off-limits topics are kept out of what the agent reads.',
};

interface Props {
  draft: BriefDraft;
  onChange: (next: BriefDraft) => void;
  /** Called from the review step. */
  onFinish: () => void;
  finishLabel: string;
  pendingLabel: string;
  isPending: boolean;
  /** Back from the first step (to the project name in the create flow). Omit to hide Back there. */
  onExit?: () => void;
  exitLabel?: string;
}

/** The guided brief: one question at a time, every step skippable, ending in a review. */
export function BriefWizard({
  draft,
  onChange,
  onFinish,
  finishLabel,
  pendingLabel,
  isPending,
  onExit,
  exitLabel = 'Back',
}: Props) {
  const [index, setIndex] = useState(0);
  const review = index >= BRIEF_STEPS.length;
  const step = review ? null : BRIEF_STEPS[index]!;
  const filled = step ? stepFilled(step.id, draft) : false;
  const missing = missingSteps(draft);

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex items-center gap-1.5" aria-label="Brief progress">
        {BRIEF_STEPS.map((s, i) => {
          const done = stepFilled(s.id, draft);
          const current = i === index;
          return (
            <li key={s.id} className="flex-1">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={current ? 'step' : undefined}
                aria-label={`${s.title}${done ? ' (answered)' : ''}`}
                className="group flex w-full flex-col gap-1 focus-ring"
              >
                <span
                  className={cn(
                    'h-1 w-full rounded-full transition-colors',
                    current ? 'bg-focus' : done ? 'bg-fg-secondary' : 'bg-border',
                  )}
                />
              </button>
            </li>
          );
        })}
        <li className="flex-1">
          <button
            type="button"
            onClick={() => setIndex(BRIEF_STEPS.length)}
            aria-current={review ? 'step' : undefined}
            aria-label="Review"
            className="flex w-full focus-ring"
          >
            <span className={cn('h-1 w-full rounded-full', review ? 'bg-focus' : 'bg-border')} />
          </button>
        </li>
      </ol>

      {step ? (
        <section className="flex flex-col gap-4" aria-labelledby="brief-step-title">
          <div className="flex flex-col gap-1">
            <p className="type-caption text-fg-secondary">
              Question {index + 1} of {BRIEF_STEPS.length}
            </p>
            <h3 id="brief-step-title" className="type-heading-sm text-fg">
              {step.title}
            </h3>
            <p className="type-caption text-fg-secondary">{WHY[step.id]}</p>
          </div>
          <BriefStepFields step={step.id} draft={draft} onChange={onChange} />
          {!filled && step.id !== 'context' && <BriefSkipNotice />}
        </section>
      ) : (
        <section className="flex flex-col gap-4" aria-labelledby="brief-review-title">
          <div className="flex flex-col gap-1">
            <h3 id="brief-review-title" className="type-heading-sm text-fg">
              Your brief
            </h3>
            <p className="type-caption text-fg-secondary">
              You can change any of this later from the project page.
            </p>
          </div>
          {isBriefEmpty(draft) ? (
            <p className="text-sm text-fg-secondary">
              Nothing added yet. The project will work as usual.
            </p>
          ) : (
            <BriefSummary draft={draft} />
          )}
          {missing.length > 0 && <BriefSkipNotice />}
        </section>
      )}

      <div className="mt-1 flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          onClick={() => (index === 0 ? onExit?.() : setIndex(index - 1))}
          disabled={isPending || (index === 0 && !onExit)}
        >
          {index === 0 ? exitLabel : 'Back'}
        </Button>
        {step ? (
          <Button variant={filled ? 'primary' : 'secondary'} onClick={() => setIndex(index + 1)}>
            {filled || step.id === 'context' ? 'Next' : 'Skip'}
          </Button>
        ) : (
          <Button onClick={onFinish} isLoading={isPending} loadingText={pendingLabel}>
            {finishLabel}
          </Button>
        )}
      </div>
      {step && (
        <button
          type="button"
          onClick={() => setIndex(BRIEF_STEPS.length)}
          className="-mt-2 self-center type-caption text-fg-secondary underline-offset-2 hover:text-fg hover:underline focus-ring"
        >
          Finish later
        </button>
      )}
    </div>
  );
}
