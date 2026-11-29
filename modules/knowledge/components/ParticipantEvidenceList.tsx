'use client';

import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { ROUTES } from '@/shared/constants/routes';
import { formatMs } from '../domain/knowledge.domain';
import { useParticipantEvidence } from '../hooks/use-knowledge';
import { TagPicker } from './TagPicker';

/** Everything a participant said that was saved as evidence, linked back to the source. */
export function ParticipantEvidenceList({
  projectId,
  participantId,
  readOnly,
}: {
  projectId: string;
  participantId: string;
  readOnly?: boolean;
}) {
  const evidence = useParticipantEvidence(projectId, participantId);
  if (evidence.isLoading) return <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>;
  if (evidence.isError)
    return <p className="p-4 type-body-sm text-danger-text">Could not load evidence.</p>;
  const list = evidence.data ?? [];
  if (list.length === 0) {
    return (
      <p className="p-4 type-body-sm text-fg-secondary">
        No evidence from this participant yet. Select their words in a source to save some.
      </p>
    );
  }
  return (
    <ul role="list" aria-label="Evidence" className="flex flex-col">
      {list.map((e) => (
        <li
          key={e.id}
          className="flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0"
        >
          <Link
            href={ROUTES.source(projectId, e.sourceId, e.id)}
            className="rounded-xs type-body text-fg hover:underline focus-ring"
          >
            “{e.content}”
          </Link>
          <span className="flex flex-wrap items-center gap-2 type-caption text-fg-secondary">
            <span>{e.sourceTitle}</span>
            {e.startMs != null && <span className="font-mono">{formatMs(e.startMs)}</span>}
            {e.observationIds.length > 0 && (
              <Badge tone="accent">
                {e.observationIds.length}{' '}
                {e.observationIds.length === 1 ? 'observation' : 'observations'}
              </Badge>
            )}
          </span>
          <TagPicker
            projectId={projectId}
            target={{ evidenceId: e.id }}
            tags={e.tags}
            readOnly={readOnly}
          />
        </li>
      ))}
    </ul>
  );
}
