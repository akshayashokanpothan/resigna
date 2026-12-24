'use client';

import { useAISettings } from '@/modules/ai';
import { useFirstWorkspace } from '@/modules/workspace';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import {
  canFinishOnRules,
  currentStep,
  money,
  moreToSpend,
  STEP_LABELS,
} from '../../domain/run.domain';
import type { useChangeRun } from '../../hooks/use-runs';
import type { RunDetail } from '../../types/run.types';

/** A run at its spending limit: finish without an engine, or allow a little more. */
export function LimitChoice({
  run,
  canEdit,
  change,
}: {
  run: RunDetail;
  canEdit: boolean;
  change: ReturnType<typeof useChangeRun>;
}) {
  const { workspace } = useFirstWorkspace();
  const settings = useAISettings(workspace?.id);
  const step = currentStep(run.steps)?.kind;
  const more = moreToSpend(step);
  const left = settings.data && Math.max(0, settings.data.monthlyCapUsd - settings.data.spend);
  const engine = run.steps.find((s) => s.kind === 'read')?.engine ?? 'The engine';
  const goesOn =
    step === 'check'
      ? 'Chorus also checks if a finding says more than its quotes.'
      : step === 'findings'
        ? `${engine} writes the introduction${run.options.claims ? ', and Chorus checks the findings against their quotes' : ''}.`
        : `It goes on with “${step ? STEP_LABELS[step] : 'the next step'}”.`;

  const choices = [
    ...(canFinishOnRules(step)
      ? [
          {
            action: 'finish' as const,
            title: 'Finish without spending more',
            text: `${step === 'findings' ? 'The page gets its plain introduction, and the' : 'The'} last check runs on rules only: evidence, counts, disagreement and personal details.`,
            button: 'Finish with rules',
          },
        ]
      : []),
    {
      action: 'resume' as const,
      title: `Allow ${money(more)} more`,
      text: `${goesOn}${left === undefined ? '' : ` You have ${money(left)} left this month.`}`,
      button: `Allow ${money(more)}`,
    },
  ];

  return (
    <div>
      <h2 className="type-heading-sm text-fg">This run reached its spending limit</h2>
      <p className="mb-4 max-w-xl text-sm text-fg-secondary">
        It has spent {money(run.spentUsd)} of {money(run.spendLimitUsd)}. Everything so far is
        saved. How should it go on?
      </p>
      <ul className="flex max-w-[620px] flex-col gap-2">
        {choices.map((c, i) => (
          <li key={c.action}>
            <Card padding="none" className="flex flex-wrap items-center gap-4 px-4 py-3.5">
              <div className="min-w-[200px] flex-1">
                <p className="text-sm font-medium text-fg">{c.title}</p>
                <p className="mt-0.5 text-xs text-fg-secondary">{c.text}</p>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant={i === 0 ? 'primary' : 'secondary'}
                  disabled={change.isPending}
                  onClick={() => change.mutate(c.action)}
                >
                  {c.button}
                </Button>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
