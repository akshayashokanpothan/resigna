'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/Button';
import { plural } from '../../domain/run.domain';
import { useAnswerClaim, useQuotes } from '../../hooks/use-runs';
import type { RunClaim } from '../../types/run.types';
import { Quotes } from './Quotes';

/** A finding that says more than its quotes, next to wording they do support. A person picks. */
export function ClaimCard({
  runId,
  projectId,
  claim,
  canEdit,
  onAnswered,
}: {
  runId: string;
  projectId: string;
  claim: RunClaim;
  canEdit: boolean;
  onAnswered?: (used: boolean) => void;
}) {
  const [reading, setReading] = useState(false);
  const quotes = useQuotes(claim.quoteIds, reading);
  const answer = useAnswerClaim(runId);
  const choose = (use: boolean) =>
    answer.mutate({ insightId: claim.insightId, use }, { onSuccess: () => onAnswered?.(use) });

  return (
    <div className="flex flex-col gap-2 rounded-control bg-layer-hover px-3 py-2.5 text-[13px] text-fg">
      <div>
        <p className="text-xs text-fg-secondary">You accepted</p>
        <p>{claim.statement}</p>
      </div>
      <div>
        <p className="text-xs text-fg-secondary">What the quotes support</p>
        <p>{claim.suggestion}</p>
      </div>
      <p className="text-xs text-fg-secondary">{claim.why}</p>
      <div className="flex flex-wrap gap-2 pt-1">
        {canEdit && (
          <>
            <Button size="sm" onClick={() => choose(true)} disabled={answer.isPending}>
              Use this wording
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => choose(false)}
              disabled={answer.isPending}
            >
              Keep mine
            </Button>
          </>
        )}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={reading}
          onClick={() => setReading(!reading)}
        >
          {reading ? 'Hide the quotes' : `Read the ${plural(claim.quoteIds.length, 'quote')}`}
        </Button>
      </div>
      {reading &&
        (quotes.data ? (
          <Quotes quotes={quotes.data} projectId={projectId} />
        ) : (
          <p role="status" className="text-xs text-fg-secondary">
            {quotes.isError ? 'Could not load the quotes.' : 'Loading the quotes…'}
          </p>
        ))}
    </div>
  );
}
