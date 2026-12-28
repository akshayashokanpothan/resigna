'use client';

import Link from 'next/link';
import { ArrowRight } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { ROUTES } from '@/shared/constants/routes';
import type { SourceNextStep as Step } from '../domain/knowledge.domain';

/** One clear "what now" under the counts, so a finished source never feels like a dead end. */
export function SourceNextStep({
  step,
  projectId,
  studyId,
  onReview,
  onShowEvidence,
}: {
  step: Step;
  projectId: string;
  studyId: string;
  onReview: () => void;
  onShowEvidence: () => void;
}) {
  const copy = {
    review: {
      title: `Review ${step.kind === 'review' ? step.count : 0} suggestion${step.kind === 'review' && step.count === 1 ? '' : 's'}`,
      body: 'Accept what is right, dismiss the rest. Nothing is kept until you accept it.',
    },
    evidence: {
      title: 'Next: pick out the moments that matter',
      body: 'Select text in the source and save it as evidence, or use Find more evidence above the text.',
    },
    observations: {
      title: 'Next: say what each moment shows',
      body: 'Add an observation to a piece of evidence, or use Suggest observations.',
    },
    tags: {
      title: 'Next: tag what you noticed',
      body: 'Tags group observations across sources. Add them by hand or use Suggest tags.',
    },
    done: {
      title: 'This source is organised',
      body: 'Next, add another source to this study, or look for patterns across all of them.',
    },
  }[step.kind];

  return (
    <div
      className="mx-3 flex flex-col gap-2 rounded-card border border-border bg-surface p-3"
      data-testid="source-next-step"
    >
      <p className="text-sm font-medium text-fg">{copy.title}</p>
      <p className="type-caption text-fg-secondary">{copy.body}</p>
      <div className="flex flex-wrap items-center gap-2">
        {step.kind === 'review' && (
          <Button size="sm" onClick={onReview}>
            Open suggestions
          </Button>
        )}
        {(step.kind === 'observations' || step.kind === 'tags') && (
          <Button size="sm" variant="secondary" onClick={onShowEvidence}>
            Open evidence
          </Button>
        )}
        {step.kind === 'done' && (
          <>
            <Link
              href={ROUTES.study(projectId, studyId)}
              className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3 text-sm text-on-accent focus-ring"
            >
              Back to the study
            </Link>
            <Link
              href={ROUTES.project(projectId, 'themes')}
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border px-3 text-sm text-fg focus-ring hover:bg-layer-hover"
            >
              Find patterns <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
