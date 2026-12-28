'use client';

import Link from 'next/link';
import { MessageSquarePlus, Sparkles, Tag as TagIcon } from '@/shared/icons';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { Button } from '@/shared/components/Button';
import { ROUTES } from '@/shared/constants/routes';
import { useRunSuggestions, type SuggestionKind } from '../hooks/use-knowledge';

interface AIActionBarProps {
  projectId: string;
  sourceId: string;
  /** Called after a run finishes, so the review list can come into view. */
  /** Called when a run starts, so its steps and results can come into view. */
  onRan?: (kind: SuggestionKind) => void;
  /** Evidence already saved from this source: once there is some, the next step becomes the main button. */
  evidenceCount?: number;
}

/**
 * The AI actions for a source, in a bar on top of its text: which engine runs
 * and the three ways to ask it for suggestions. Results go to the review list.
 */
export function AIActionBar({ projectId, sourceId, onRan, evidenceCount = 0 }: AIActionBarProps) {
  const hasEvidence = evidenceCount > 0;
  const status = useAIStatus();
  const run = useRunSuggestions(projectId, sourceId);

  const enabled = status.data?.aiEnabled ?? false;
  const plan = status.data?.plan ?? 'free';
  const engine = AI_ENGINES[plan];
  const atCap = plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const canRun = !status.isLoading && enabled && !atCap && !run.isPending;
  const busy = run.isPending ? run.variables : null;

  const runButton = (
    kind: SuggestionKind,
    label: string,
    icon: typeof Sparkles,
    variant: 'primary' | 'secondary' = 'secondary',
  ) => (
    <Button
      size="sm"
      variant={variant}
      leadingIcon={icon}
      disabled={!canRun}
      isLoading={busy === kind}
      loadingText="Reading…"
      onClick={() => {
        onRan?.(kind);
        run.mutate(kind);
      }}
    >
      {label}
    </Button>
  );

  return (
    <div
      role="region"
      aria-label="AI suggestions for this source"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-accent-subtle px-5 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
        <span className="type-label text-fg">AI suggestions</span>
        {status.isLoading ? null : !enabled ? (
          <span className="type-caption text-fg-secondary">
            Off.{' '}
            <Link
              href={`${ROUTES.settings}?tab=ai`}
              className="text-accent-text hover:underline focus-ring rounded-xs"
            >
              Turn on in Settings
            </Link>
          </span>
        ) : atCap ? (
          <span className="type-caption text-warning-text">
            Monthly limit reached.{' '}
            <Link
              href={`${ROUTES.settings}?tab=ai`}
              className="text-accent-text hover:underline focus-ring rounded-xs"
            >
              Settings
            </Link>
          </span>
        ) : (
          <span className="type-caption text-fg-secondary">
            {engine.name}
            {plan === 'free' ? ' · free' : ''}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2" data-tour="evidence-find">
        {runButton(
          'evidence',
          hasEvidence ? 'Find more evidence' : 'Find evidence',
          Sparkles,
          hasEvidence ? 'secondary' : 'primary',
        )}
        {runButton(
          'observations',
          'Suggest observations',
          MessageSquarePlus,
          hasEvidence ? 'primary' : 'secondary',
        )}
        {runButton('tags', 'Suggest tags', TagIcon)}
      </div>
    </div>
  );
}
