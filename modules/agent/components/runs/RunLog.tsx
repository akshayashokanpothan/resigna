import { istTime, IST_LABEL } from '@/shared/utils/ist';
import type { RunEvent } from '../../types/run.types';

const clock = { format: (d: Date) => `${istTime(d)} ${IST_LABEL}` };

/** What the run did and why, newest first. */
export function RunLog({ events }: { events: RunEvent[] }) {
  return (
    <section aria-label="What it did and why">
      <h2 className="mb-1 text-xs font-medium text-fg-secondary">What it did and why</h2>
      <ol className="flex flex-col">
        {events.map((e) => (
          <li key={e.id} className="flex gap-4 border-b border-border py-3 last:border-0">
            <time
              dateTime={e.createdAt}
              className="w-16 shrink-0 font-mono text-xs leading-5 text-fg-secondary"
            >
              {clock.format(new Date(e.createdAt))}
            </time>
            <div className="min-w-0">
              <p className="text-[13px] text-fg">
                {e.title}
                {e.userId && <span className="text-fg-secondary"> · by a person</span>}
              </p>
              {e.detail && <p className="text-xs leading-5 text-fg-secondary">{e.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
