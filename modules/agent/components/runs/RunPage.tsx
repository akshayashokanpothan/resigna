'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Clock, Newspaper, Pause, Play, Repeat, RotateCcw, Square } from '@/shared/icons';
import { useWorkspaceAccess } from '@/modules/workspace';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { Notification } from '@/shared/components/Notification';
import { RunStatus, RunSteps } from '@/shared/components/Run';
import { SignalTrace } from '@/shared/components/SignalTrace';
import { SkeletonCard } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import {
  currentStep,
  isOpen,
  isReview,
  needsPerson,
  STEP_DOING,
  STEP_LABELS,
} from '../../domain/run.domain';
import { useAgentRun, useChangeRun, useInlineRunner } from '../../hooks/use-runs';
import type { RunAction, RunDetail } from '../../types/run.types';
import { LimitChoice } from './LimitChoice';
import { RunFacts } from './RunFacts';
import { RunHeader } from './RunHeader';
import { RunLog } from './RunLog';
import { RunResult } from './RunResult';
import { RunReview } from './RunReview';

/** One run: its steps on the left, and in the middle whatever it needs or did. */
export function RunPage({ runId }: { runId: string }) {
  const query = useAgentRun(runId);
  const { canEdit } = useWorkspaceAccess();
  const change = useChangeRun(runId);
  const [stopping, setStopping] = useState(false);
  const run = query.data;
  useInlineRunner(run, canEdit);

  if (query.isError && !run) return <NetworkError onRetry={() => void query.refetch()} />;
  if (query.isPending) {
    return (
      <div className="grid gap-4 p-6" aria-busy="true">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }
  if (!run) return <NotFound />;

  const step = currentStep(run.steps);
  const reviewing = run.status === 'waiting' && step && isReview(step.kind) ? step.kind : null;
  const atLimit = run.status === 'paused' && run.pauseReason === 'limit';
  const act = (action: RunAction) => ({
    onClick: () => change.mutate(action),
    disabled: change.isPending,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RunHeader
        state={<RunStatus state={needsPerson(run) ? 'waiting' : run.status} />}
        about={`${run.studyTitle} · ${run.projectName}`}
        title="Prepare findings"
      >
        {canEdit && (
          <>
            {isOpen(run.status) && (
              <Button
                variant="ghost"
                leadingIcon={Square}
                onClick={() => setStopping(true)}
                disabled={change.isPending}
              >
                Stop
              </Button>
            )}
            {run.status === 'working' && (
              <Button variant="secondary" leadingIcon={Pause} {...act('pause')}>
                Pause
              </Button>
            )}
            {run.status === 'paused' && !atLimit && (
              <Button leadingIcon={Play} {...act('resume')}>
                Continue
              </Button>
            )}
            {run.status === 'failed' && (
              <Button leadingIcon={RotateCcw} {...act('retry')}>
                Try again
              </Button>
            )}
            {(run.status === 'finished' || run.status === 'stopped') && (
              <Link
                href={ROUTES.agentPlan(run.projectId, run.studyId)}
                className={buttonVariants({ variant: 'secondary' })}
              >
                <Repeat size={16} aria-hidden="true" />
                Run again
              </Link>
            )}
          </>
        )}
        {run.status === 'finished' && run.findingsPageId && (
          <Link
            href={ROUTES.findingsPage(run.projectId, run.findingsPageId)}
            className={buttonVariants()}
          >
            <Newspaper size={16} aria-hidden="true" />
            Open findings page
          </Link>
        )}
      </RunHeader>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* On a narrow screen, what the run needs comes before its steps. */}
        <div className="order-last shrink-0 border-t border-border p-3 lg:order-none lg:w-[320px] lg:overflow-y-auto lg:border-t-0 lg:border-r">
          <RunSteps
            currentId={isOpen(run.status) || run.status === 'failed' ? step?.kind : null}
            steps={run.steps.map((s) => ({
              id: s.kind,
              title: STEP_LABELS[s.kind],
              // A run that is not moving has no step at work.
              state:
                atLimit && s.kind === step?.kind
                  ? 'waiting'
                  : s.status === 'running' && run.status !== 'working'
                    ? 'todo'
                    : s.status,
              detail: atLimit && s.kind === step?.kind ? 'Paused at the spending limit' : s.detail,
              by: s.engine,
              person: isReview(s.kind),
            }))}
          />
        </div>
        {reviewing ? (
          <div className="flex min-w-0 flex-1 flex-col">
            <RunReview
              key={reviewing}
              runId={run.id}
              projectId={run.projectId}
              step={reviewing}
              claims={run.claims}
              canEdit={canEdit}
            />
          </div>
        ) : (
          <>
            <div className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:overflow-y-auto">
              <Now run={run} canEdit={canEdit} change={change} />
              <RunLog events={run.events} />
            </div>
            <RunFacts run={run} />
          </>
        )}
      </div>

      <Dialog
        open={stopping}
        onClose={() => setStopping(false)}
        size="sm"
        title="Stop this run?"
        description="It can’t be continued after this. What you accepted stays, and its suggestions wait in the project."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setStopping(false)}>
            Keep it
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setStopping(false);
              change.mutate('stop');
            }}
          >
            Stop run
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function Now({
  run,
  canEdit,
  change,
}: {
  run: RunDetail;
  canEdit: boolean;
  change: ReturnType<typeof useChangeRun>;
}) {
  const step = currentStep(run.steps);
  if (run.status === 'finished') return <RunResult run={run} canEdit={canEdit} />;
  if (run.status === 'failed') {
    return (
      <Notification tone="danger" title="The run could not go on">
        {run.errorMessage ?? 'Nothing was lost: try again.'}
      </Notification>
    );
  }
  if (run.status === 'stopped') {
    return (
      <Notification tone="info" title="This run was stopped">
        {run.errorMessage ??
          'What you accepted stays in the project. Its other suggestions wait there too.'}
      </Notification>
    );
  }
  if (run.status === 'paused') {
    return run.pauseReason === 'limit' ? (
      <LimitChoice run={run} canEdit={canEdit} change={change} />
    ) : (
      <Notification tone="info" title="Paused">
        Nothing is running. Continue when you are ready.
      </Notification>
    );
  }
  return (
    <div>
      <div
        role="status"
        className="flex items-center gap-3 rounded-card border border-accent-border bg-surface-raised px-4 py-3"
      >
        <SignalTrace size="md" decorative className="text-accent-text" />
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-fg">
            {step ? STEP_DOING[step.kind] : 'Finishing'}
          </p>
          {step?.detail && <p className="text-xs text-fg-secondary">{step.detail}</p>}
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-fg-secondary">
        <Clock size={13} className="shrink-0" aria-hidden="true" />
        {run.runner === 'inngest'
          ? 'You can leave this page. R-Agent keeps working, and Home shows when it needs you.'
          : canEdit
            ? 'Keep this page open while it works. If you leave, it waits and goes on when you come back.'
            : 'It goes on while an editor has this page open.'}
      </p>
    </div>
  );
}
