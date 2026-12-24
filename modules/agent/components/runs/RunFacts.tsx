'use client';

import { useAISettings } from '@/modules/ai';
import { useFirstWorkspace } from '@/modules/workspace';
import { PropertyGroup, PropertyRow } from '@/shared/components/PropertyPanel';
import { RunMeter } from '@/shared/components/Run';
import { money, stepsDone } from '../../domain/run.domain';
import type { RunDetail } from '../../types/run.types';
import { MonthUseBox } from './MonthUseBox';

const kept = (keep: number | undefined, left: number | undefined, ended = false) =>
  keep === undefined
    ? ended
      ? 'None'
      : 'After your review'
    : `${keep} kept${left ? `, ${left} left` : ''}`;

/** The numbers beside a run. */
export function RunFacts({ run }: { run: RunDetail }) {
  const s = run.summary;
  const { workspace } = useFirstWorkspace();
  const settings = useAISettings(workspace?.id);
  const free = run.spentUsd === 0 && run.steps.some((x) => x.engine === 'Resigna Basic');
  return (
    <aside
      aria-label="About this run"
      className="flex shrink-0 flex-col gap-3 border-t border-border p-3 lg:w-[272px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
    >
      <section className="rounded-control border border-border bg-canvas/40 p-3">
        <h2 className="mb-1 text-xs font-medium text-fg-secondary">This run</h2>
        {free ? (
          <p className="py-1.5 text-[13px] text-fg">Free on Resigna Basic</p>
        ) : (
          <RunMeter
            label="Spent"
            value={run.spentUsd}
            max={run.spendLimitUsd}
            text={`${money(run.spentUsd)} of ${money(run.spendLimitUsd)}`}
          />
        )}
        <RunMeter
          label="Steps"
          value={stepsDone(run.steps)}
          max={run.steps.length}
          text={`${stepsDone(run.steps)} of ${run.steps.length}`}
        />
      </section>
      {!free && settings.data && (
        <MonthUseBox
          month={{
            spentUsd: settings.data.spend,
            capUsd: settings.data.monthlyCapUsd,
            deepUsed: settings.data.deepRunsUsed,
            deepLimit: settings.data.deepRunsLimit,
          }}
        />
      )}
      <PropertyGroup title="So far">
        <PropertyRow label="Quotes">{s.quotes ?? 0} suggested</PropertyRow>
        <PropertyRow label="Observations">
          {s.keptObservations === undefined
            ? `${s.observations ?? 0} suggested`
            : kept(s.keptObservations, s.leftObservations)}
        </PropertyRow>
        <PropertyRow label="Insights">
          {s.keptInsights === undefined && s.insights
            ? `${s.insights} suggested`
            : kept(s.keptInsights, s.leftInsights, run.finishedAt !== null)}
        </PropertyRow>
        {run.options.tickets && (
          <PropertyRow label="Tickets">
            {s.ticketIds === undefined
              ? run.finishedAt !== null
                ? 'None'
                : 'At the end'
              : `${s.ticketIds.length} created${s.leftTickets ? `, ${s.leftTickets} left` : ''}`}
          </PropertyRow>
        )}
      </PropertyGroup>
      {!!s.leftOut?.length && (
        <section className="rounded-control border border-border bg-canvas/40 p-3">
          <h2 className="mb-1.5 text-xs font-medium text-fg-secondary">Left out</h2>
          <ul className="flex flex-col gap-1 text-[13px] text-fg">
            {s.leftOut.map((l, i) => (
              <li key={`${l.title}-${i}`}>
                {l.title}: {l.reason}.
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
