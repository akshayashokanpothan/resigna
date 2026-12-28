import Link from 'next/link';
import { ArrowRight } from '@/shared/icons';
import { RunStatus } from '@/shared/components/Run';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { formatRelativeDate } from '@/shared/utils/format';
import { isOpen, needsPerson, runLine, stepsDone } from '../../domain/run.domain';
import type { AgentRun } from '../../types/run.types';

/** One run in a list (Home, R-Agent). The whole row opens the run. */
export function RunRow({ run }: { run: AgentRun }) {
  return (
    <li>
      <Link
        href={ROUTES.agentRun(run.id)}
        className={cn(
          'flex flex-col gap-1 px-4 py-2.5 text-[13px] text-fg transition-colors hover:bg-layer-hover focus-ring-inset sm:flex-row sm:items-center sm:gap-3',
          needsPerson(run) && 'bg-warning-subtle',
        )}
      >
        <RunStatus
          state={needsPerson(run) ? 'waiting' : run.status}
          className="w-fit sm:w-[124px] sm:justify-center"
        />
        <span className="min-w-0 truncate">{runLine(run)}</span>
        <span className="shrink-0 text-xs text-fg-secondary sm:ml-auto">
          {run.projectName} ·{' '}
          {isOpen(run.status)
            ? `${stepsDone(run.steps)} of ${run.steps.length} steps`
            : formatRelativeDate(run.finishedAt ?? run.createdAt)}
        </span>
        <ArrowRight
          size={14}
          className="hidden shrink-0 text-fg-muted sm:block"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}
