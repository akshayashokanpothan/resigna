'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Clock, Lock, Play, ShieldCheck } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Switch } from '@/shared/components/Choice';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Notification } from '@/shared/components/Notification';
import { PropertyGroup, PropertyRow } from '@/shared/components/PropertyPanel';
import { PlanList } from '@/shared/components/Run';
import { SkeletonCard } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import {
  isReview,
  money,
  optionsFor,
  planSteps,
  plural,
  STEP_LABELS,
} from '../../domain/run.domain';
import { useRunPlan, useStartRun } from '../../hooks/use-runs';
import type { PlanFacts, RunOptions, RunPlan } from '../../types/run.types';
import { MonthUseBox } from './MonthUseBox';
import { RunHeader } from './RunHeader';

/** The plan for a study, read before anything runs. */
export function RunPlanPage() {
  const params = useSearchParams();
  const router = useRouter();
  const projectId = params.get('project') ?? undefined;
  const studyId = params.get('study') ?? undefined;
  const plan = useRunPlan(projectId, studyId);
  const start = useStartRun();
  const [chosen, setChosen] = useState<Pick<RunOptions, 'chorus' | 'tickets'>>({});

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
  const options = optionsFor(p.facts, { ...p.defaults, ...chosen });
  const steps = planSteps(p.facts, options);
  const stops = steps.filter((s) => isReview(s.kind)).length;
  const begin = () =>
    start.mutate(
      { projectId, studyId, chorus: !!options.chorus, tickets: !!options.tickets },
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
              Nothing has run yet. R-Agent stops at the {stops === 3 ? 'three' : 'two'} points
              marked with a hand and waits for you.
            </p>
            <PlanList
              items={steps.map((s) => ({
                id: s.kind,
                title: STEP_LABELS[s.kind],
                note: s.note,
                by: s.engine,
                person: isReview(s.kind),
              }))}
            />
            <RunChoices
              facts={p.facts}
              options={options}
              onChange={(o) => setChosen({ ...chosen, ...o })}
            />
          </div>
        </div>
        <PlanSide plan={p} options={options} stops={stops} />
      </div>
    </div>
  );
}

/** What a person can switch before the run starts. The plan above changes with it. */
function RunChoices({
  facts: f,
  options,
  onChange,
}: {
  facts: PlanFacts;
  options: RunOptions;
  onChange: (o: Pick<RunOptions, 'chorus' | 'tickets'>) => void;
}) {
  return (
    <section aria-labelledby="run-choices">
      <h2 id="run-choices" className="mb-2 text-xs font-medium text-fg-secondary">
        Choose for this run
      </h2>
      <div className="divide-y divide-border rounded-card border border-border">
        {f.deepLeft !== null && (
          <div className="px-4 py-3">
            <Switch
              label="Use Chorus for insights"
              description={
                f.deepLeft > 0
                  ? `The deeper engine. Uses 1 of the ${plural(f.deepLeft, 'deep run')} left this month. Off: ${f.engine} drafts them.`
                  : `No deep runs are left this month, so ${f.engine} drafts them.`
              }
              checked={!!options.chorus}
              onCheckedChange={(chorus) => onChange({ chorus })}
              disabled={f.deepLeft === 0}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Switch
            label="Offer Linear tickets at the end"
            description={
              f.linear
                ? 'Linear is connected. You pick which insights become tickets.'
                : 'Connect Linear first. Nothing is ever sent without you.'
            }
            checked={!!options.tickets}
            onCheckedChange={(tickets) => onChange({ tickets })}
            disabled={!f.linear}
          />
          {!f.linear && (
            <Link
              href={ROUTES.settingsSection('integrations')}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Connect Linear
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function PlanSide({
  plan: p,
  options,
  stops,
}: {
  plan: RunPlan;
  options: RunOptions;
  stops: number;
}) {
  const f = p.facts;
  const chorus = options.chorus || options.claims;
  const item = 'flex gap-2 text-[13px]';
  return (
    <aside
      aria-label="Before you start"
      className="flex shrink-0 flex-col gap-3 border-t border-border p-3 lg:w-[320px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
    >
      <PropertyGroup title="Before you start">
        <PropertyRow label={chorus ? 'Engines' : 'Engine'}>
          {f.engine}
          {chorus && ' and Chorus'}
        </PropertyRow>
        <PropertyRow label="Your reviews">{stops}</PropertyRow>
        <PropertyRow label="Most it spends">
          {f.free ? 'Nothing, it is free' : money(p.spendLimitUsd)}
        </PropertyRow>
      </PropertyGroup>
      {!f.free && <MonthUseBox month={p.month} />}
      <section className="rounded-control border border-border bg-canvas/40 p-3">
        <h2 className="mb-2 text-xs font-medium text-fg-secondary">What it may read</h2>
        <p className={item}>
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success-text" aria-hidden="true" />
          {f.readable} of {plural(f.total, 'interview')} in this study.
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
          {[
            'Suggest quotes, themes and insights',
            'Save one draft findings page',
            ...(options.tickets ? ['Prepare Linear tickets for you to send'] : []),
          ].map((t) => (
            <li key={t} className={item}>
              <Check size={14} className="mt-0.5 shrink-0 text-success-text" aria-hidden="true" />
              {t}
            </li>
          ))}
          <li className={`${item} text-fg-secondary`}>
            <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            Never: {options.tickets && 'send tickets, '}accept its own work, publish, share, delete
            or invite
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
