'use client';

import { useEvidenceUsage } from '../hooks/use-knowledge';
import type { EvidenceUsage } from '../types/knowledge.types';

const TYPE_LABEL: Record<EvidenceUsage['targetType'], string> = {
  observation: 'Observation',
  theme: 'Theme',
  insight: 'Insight',
  opportunity: 'Opportunity',
  decision: 'Decision',
  artifact_version: 'Artifact',
};

/** Everything that uses one piece of evidence: traceability upward (evidence_usage()). */
export function EvidenceUsageList({
  projectId,
  evidenceId,
}: {
  projectId: string;
  evidenceId: string;
}) {
  const usage = useEvidenceUsage(projectId, evidenceId);
  if (usage.isLoading)
    return <p className="type-caption text-fg-secondary">Loading where it’s used…</p>;
  if (usage.isError)
    return <p className="type-caption text-danger-text">Could not load where it’s used.</p>;
  const rows = usage.data ?? [];
  if (rows.length === 0)
    return <p className="type-caption text-fg-secondary">Not used anywhere yet.</p>;
  return (
    <ul className="flex flex-col gap-1" aria-label="Used in">
      {rows.map((u) => (
        <li
          key={`${u.targetType}-${u.targetId}-${u.via}`}
          className="type-caption text-fg-secondary"
        >
          <span className="font-medium text-fg">{TYPE_LABEL[u.targetType]}</span>
          {u.via === 'observation' && ' (through an observation)'}
          {u.stance && u.stance !== 'supports' && ` · ${u.stance}`}: {u.label}
        </li>
      ))}
    </ul>
  );
}
