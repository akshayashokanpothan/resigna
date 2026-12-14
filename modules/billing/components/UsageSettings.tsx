'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { loadAISettings, spendThisMonth } from '@/modules/ai/repositories/ai.repository';
import { useFirstWorkspace } from '@/modules/workspace';
import { Badge } from '@/shared/components/Badge';
import { buttonVariants } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { PLANS } from '../domain/plans';
import { useBillingSummary } from '../hooks/use-billing';
import {
  formatTokens,
  resetLine,
  upgradePrompt,
  type UsageCycle,
  summariseRuns,
  taskLabel,
  usageLevel,
  usagePercent,
  type RunRow,
  type UsageLevel,
} from '../domain/usage';

const FREE_TRANSCRIPTION_MINUTES = 120;
const FREE_PEOPLE = 3;
const FREE_PROJECTS = 3;

const fallbackStart = () => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
};

/** Settings → Usage: what this workspace used this month against what its plan allows. */
export function UsageSettings() {
  const { workspace } = useFirstWorkspace();
  const summary = useBillingSummary(workspace?.id);
  const workspaceId = workspace?.id;

  const usage = useQuery({
    queryKey: ['usage', workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const supabase = createBrowserSupabaseClient();
      const cycleRes = await supabase.rpc('workspace_usage_cycle', {
        p_workspace_id: workspaceId!,
      });
      const c = ((cycleRes.data ?? []) as Record<string, unknown>[])[0];
      const cycle: UsageCycle | null = c
        ? {
            start: String(c['cycle_start']),
            end: String(c['cycle_end']),
            paid: c['paid_cycle'] === true,
          }
        : null;
      const since = cycle?.start ?? fallbackStart();
      const [ai, spend, runs, minutes] = await Promise.all([
        loadAISettings(supabase, workspaceId!),
        spendThisMonth(supabase, workspaceId!),
        supabase
          .from('ai_runs')
          .select('task, model, input_tokens, output_tokens')
          .eq('workspace_id', workspaceId!)
          .eq('status', 'succeeded')
          .gte('created_at', since)
          .limit(5000),
        supabase
          .from('transcription_usage')
          .select('minutes')
          .eq('workspace_id', workspaceId!)
          .gte('created_at', since),
      ]);
      return {
        cycle,
        ai,
        spend,
        runs: summariseRuns((runs.data ?? []) as RunRow[]),
        minutes: ((minutes.data ?? []) as { minutes: number }[]).reduce((a, r) => a + r.minutes, 0),
      };
    },
  });

  if (!workspaceId || summary.isLoading || usage.isLoading) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading usage</span>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!summary.data || !usage.data) {
    return (
      <EmptyState
        size="compact"
        title="Could not load usage"
        description="Check your connection and try again."
      />
    );
  }

  const { cycle, ai, spend, runs, minutes } = usage.data;
  const isFree = summary.data.effectivePlan === 'free';
  const aiOn = !isFree || ai.earlyAccessAi;
  const onTrial = summary.data.status === 'trialing' && !isFree;
  const prompt = upgradePrompt(summary.data.effectivePlan, onTrial);

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="usage-plan"
        className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-surface p-5"
      >
        <div>
          <h2 id="usage-plan" className="flex items-center gap-2 type-heading-sm text-fg">
            {PLANS[summary.data.effectivePlan].name} plan
            {onTrial && <Badge tone="accent">Trial</Badge>}
          </h2>
          <p className="type-body-sm text-fg-secondary">
            {prompt?.hint ?? 'You are on our top plan. Everything here is included.'}
          </p>
        </div>
        {prompt && (
          <Link
            href={ROUTES.settingsSection('billing')}
            className={buttonVariants({ variant: 'primary' })}
          >
            {prompt.label}
          </Link>
        )}
      </section>

      <Section title="AI this cycle" note={cycle ? resetLine(cycle) : 'Resets every month.'}>
        {aiOn ? (
          <>
            <Bar
              label="AI allowance"
              used={spend}
              limit={ai.monthlyCapUsd}
              text={`$${spend.toFixed(2)} of $${ai.monthlyCapUsd.toFixed(2)}`}
            />
            {ai.deepRunsLimit !== null && (
              <Bar
                label="Deep runs (Chorus)"
                used={ai.deepRunsUsed}
                limit={ai.deepRunsLimit}
                text={`${ai.deepRunsUsed} of ${ai.deepRunsLimit}`}
              />
            )}
            <p className="type-body-sm text-fg-secondary">
              {runs.runs} AI {runs.runs === 1 ? 'run' : 'runs'} · {formatTokens(runs.tokens)} tokens
              used. When the allowance is reached, AI stops until the next reset; nothing is lost.
            </p>
          </>
        ) : (
          <p className="type-body-sm text-fg-secondary">
            Free uses Resigna Basic, which costs nothing and has no AI allowance.
          </p>
        )}
      </Section>

      {aiOn && runs.byTask.length > 0 && (
        <Section title="By task">
          <ul role="list" className="flex flex-col divide-y divide-border">
            {runs.byTask.map((t) => (
              <li key={t.task} className="flex items-center justify-between py-2 type-body-sm">
                <span className="text-fg">{taskLabel(t.task)}</span>
                <span className="text-fg-secondary">
                  {t.runs} {t.runs === 1 ? 'run' : 'runs'} · {formatTokens(t.tokens)} tokens
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Workspace">
        <Bar
          label="Transcription"
          used={minutes}
          limit={isFree ? FREE_TRANSCRIPTION_MINUTES : null}
          text={
            isFree
              ? `${minutes} of ${FREE_TRANSCRIPTION_MINUTES} min`
              : `${minutes} min · unlimited`
          }
        />
        <Bar
          label="People"
          used={summary.data.people}
          limit={isFree ? FREE_PEOPLE : null}
          text={
            isFree
              ? `${summary.data.people} of ${FREE_PEOPLE}`
              : `${summary.data.people} · unlimited`
          }
        />
        <Bar
          label="Active projects"
          used={summary.data.activeProjects}
          limit={isFree ? FREE_PROJECTS : null}
          text={
            isFree
              ? `${summary.data.activeProjects} of ${FREE_PROJECTS}`
              : `${summary.data.activeProjects} · unlimited`
          }
        />
      </Section>
    </div>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <div>
        <h2 className="type-heading-sm text-fg">{title}</h2>
        {note && <p className="type-body-sm text-fg-secondary">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const FILL: Record<UsageLevel, string> = {
  ok: 'bg-accent',
  warn: 'bg-warning',
  full: 'bg-danger',
};

function Bar({
  label,
  used,
  limit,
  text,
}: {
  label: string;
  used: number;
  limit: number | null;
  text: string;
}) {
  const level = usageLevel(used, limit);
  const percent = usagePercent(used, limit);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between type-body-sm">
        <span className="text-fg">{label}</span>
        <span className={cn('text-fg-secondary', level === 'full' && 'text-danger-text')}>
          {text}
        </span>
      </div>
      {limit !== null && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          className="h-2 overflow-hidden rounded-full bg-layer-hover"
        >
          <div
            className={cn('h-full rounded-full transition-[width] duration-base', FILL[level])}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}
