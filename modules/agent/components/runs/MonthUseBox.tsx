import { RunMeter } from '@/shared/components/Run';
import { money } from '../../domain/run.domain';
import type { MonthUse } from '../../types/run.types';

/** What the workspace has used this month, next to what it may. */
export function MonthUseBox({ month: m }: { month: MonthUse }) {
  return (
    <section className="rounded-control border border-border bg-canvas/40 p-3">
      <h2 className="mb-1 text-xs font-medium text-fg-secondary">This month</h2>
      <RunMeter
        label="AI limit"
        value={m.spentUsd}
        max={m.capUsd}
        text={`${money(m.spentUsd)} of ${money(m.capUsd)}`}
      />
      {m.deepLimit !== null && (
        <RunMeter
          label="Deep runs"
          value={m.deepUsed}
          max={m.deepLimit}
          text={`${m.deepUsed} of ${m.deepLimit} used`}
        />
      )}
    </section>
  );
}
