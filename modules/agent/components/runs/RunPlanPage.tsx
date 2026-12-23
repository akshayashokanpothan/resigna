'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Clock, Lock, Play, ShieldCheck } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Notification } from '@/shared/components/Notification';
import { PropertyGroup, PropertyRow } from '@/shared/components/PropertyPanel';
import { PlanList } from '@/shared/components/Run';
import { SkeletonCard } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { isReview, money, plural, STEP_LABELS } from '../../domain/run.domain';
import { useRunPlan, useStartRun } from '../../hooks/use-runs';
import type { RunPlan } from '../../types/run.types';
import { RunHeader } from './RunHeader';

/** The plan for a study, read before anything runs. */
export function RunPlanPage() {
  const params = useSearchParams();
  const router = useRouter();
  const projectId = params.get('project') ?? undefined;
  const studyId = params.get('study') ?? undefined;
  const plan = useRunPlan(projectId, studyId);
  const start = useStartRun();

  if (!projectId || !studyId) {
    return (
      <EmptyState
        title="Pick a study first"
        description="R-Agent works on one study at a time."
        action={
          <Link href={ROUTES.agent()} className={buttonVariants()}>
            Choose a study
          </Link>
        }
      />
    );
  }
  if (plan.isError) return <NetworkError onRetry={() => void plan.refetch()} />;
  if (!plan.data) {
    return (
      <div className="grid gap-4 p-6" aria-busy="true">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const p = plan.data;
  const begin = () =>
    start.mutate(
      { projectId, studyId },
      { onSuccess: ({ runId }) => router.push(ROUTES.agentRun(runId)) },
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RunHeader
        state={
          <Badge tone={p.blocked ? 'neutral' : 'accent'}>
            {p.blocked ? 'Can’t start yet' : 'Plan ready'}
          </Badge>
        }
        about={p.studyTitle}
        title="Prepare findings"
      >
        <Link href={ROUTES.agent()} className={buttonVariants({ variant: 'ghost' })}>
          Cancel
        </Link>
        {p.openRunId ? (
          <Link href={ROUTES.agentRun(p.openRunId)} className={buttonVariants()}>
            Open the current run
          </Link>
        ) : (
          <Button
            leadingIcon={Play}
            onClick={begin}
            disabled={!!p.blocked}
            isLoading={start.isPending || start.isSuccess}
            loadingText="Starting…"
          >
            Start run
          </Button>
        )}
      </RunHeader>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:overflow-y-auto">
          <div className="flex max-w-[760px] flex-col gap-4">
            {p.openRunId ? (
              <Notification tone="info" title="A run is already open on this study">
                Finish or stop it before you start another.
              </Notification>
            ) : (
              p.blocked && (
                <Notification tone="warning" title="This run can’t start yet">
                  {p.blocked}
                </Notification>
              )
            )}
            <p className="text-sm text-fg-secondary">
              Nothing has run yet. R-Agent stops at the two points marked with a hand and waits for
              you.
            </p>
            <PlanList
              items={p.steps.map((s) => ({
                id: s.kind,
                title: STEP_LABELS[s.kind],
                note: s.note,
                by: s.engine,
                person: isReview(s.kind),
              }))}
            />
          </div>
        </div>
        <PlanFacts plan={p} />
      </div>
    </div>
  );
}

function PlanFacts({ plan: p }: { plan: RunPlan }) {
  const item = 'flex gap-2 text-[13px]';
  return (
    <aside
      aria-label="Before you start"
      className="flex shrink-0 flex-col gap-3 border-t border-border p-3 lg:w-[320px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
    >
      <PropertyGroup title="Before you start">
        <PropertyRow label="Engine">{p.engine}</PropertyRow>
        <PropertyRow label="Your reviews">2</PropertyRow>
        <PropertyRow label="Most it spends">
          {p.free ? 'Nothing, it is free' : money(p.spendLimitUsd)}
        </PropertyRow>
      </PropertyGroup>
      <section className="rounded-control border border-border bg-canvas/40 p-3">
        <h2 className="mb-2 text-xs font-medium text-fg-secondary">What it may read</h2>
        <p className={item}>
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success-text" aria-hidden="true" />
          {p.readable} of {plural(p.total, 'interview')} in this study.
        </p>
        {p.leftOut.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1 text-xs text-fg-secondary">
            {p.leftOut.map((l) => (
              <li key={l.title}>
                Left out: {l.title}, because {l.reason}.
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-control border border-border bg-canvas/40 p-3">
        <h2 className="mb-2 text-xs font-medium text-fg-secondary">What it may do</h2>
        <ul className="flex flex-col gap-1.5">
          {['Suggest quotes, themes and insights', 'Save one draft findings page'].map((t) => (
            <li key={t} className={item}>
              <Check size={14} className="mt-0.5 shrink-0 text-success-text" aria-hidden="true" />
              {t}
            </li>
          ))}
          <li className={`${item} text-fg-secondary`}>
            <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            Never: accept its own work, publish, share, delete or invite
          </li>
        </ul>
      </section>
      <p className="flex gap-2 px-1 text-xs text-fg-secondary">
        <Clock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
        {p.background
          ? 'You can leave the page while it works. Home shows when it needs you.'
          : 'Keep the run’s page open while it works. If you leave, it waits and goes on when you come back.'}
      </p>
    </aside>
  );
}
