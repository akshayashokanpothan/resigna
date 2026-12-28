'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  Lightbulb,
  MessageSquarePlus,
  Tag as TagIcon,
  Trash2,
} from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { IconButton } from '@/shared/components/IconButton';
import { ROUTES } from '@/shared/constants/routes';
import {
  AuthorChip,
  AuthorFilterBar,
  authorEdge,
  colorForUser,
  filterByAuthor,
  personName,
  useAuthorFilter,
  useProjectPeople,
} from '@/modules/collaboration';
import { cn } from '@/shared/utils/cn';
import { OBSERVATION_KIND_LABELS, formatMs } from '../domain/knowledge.domain';
import type { Evidence, Observation } from '../types/knowledge.types';
import { EvidenceUsageList } from './EvidenceUsageList';
import { TagPicker } from './TagPicker';

interface EvidencePanelProps {
  projectId: string;
  evidence: Evidence[];
  observations: Observation[];
  participantLabels: Map<string, string>;
  focusedId: string | null;
  onFocus: (id: string | null) => void;
  onAddObservation: (evidence: Evidence) => void;
  onDelete: (evidence: Evidence) => void;
  readOnly?: boolean;
}

/** The evidence taken from one source: tags, observations it supports, and where it's used. */
export function EvidencePanel({
  projectId,
  evidence,
  observations,
  participantLabels,
  focusedId,
  onFocus,
  onAddObservation,
  onDelete,
  readOnly,
}: EvidencePanelProps) {
  const [openUsage, setOpenUsage] = useState<string | null>(null);
  const { people, me } = useProjectPeople(projectId);
  const [authorFilter] = useAuthorFilter(projectId);
  if (evidence.length === 0) {
    return (
      <p className="type-body-sm text-fg-secondary">
        Select text in the source to save it as evidence. Evidence is always the exact words of the
        source.
      </p>
    );
  }
  const byId = new Map(observations.map((o) => [o.id, o]));
  const shown = filterByAuthor(evidence, authorFilter, me);
  return (
    <div className="flex flex-col gap-2">
      <AuthorFilterBar projectId={projectId} items={evidence} />
      {shown.length === 0 && (
        <p className="type-body-sm text-fg-secondary">Nothing here from this person yet.</p>
      )}
      <ul className="flex flex-col gap-2" aria-label="Evidence">
        {shown.map((e) => {
          // The same words saved by someone else: shown once here, with both names.
          const alsoBy = evidence
            .filter(
              (o) =>
                o.id !== e.id &&
                o.createdBy &&
                o.createdBy !== e.createdBy &&
                o.sourceId === e.sourceId &&
                o.startOffset != null &&
                o.startOffset === e.startOffset &&
                o.endOffset === e.endOffset,
            )
            .map((o) => personName(o.createdBy, people));
          const who = e.participantId ? participantLabels.get(e.participantId) : null;
          const linked = e.observationIds
            .map((id) => byId.get(id))
            .filter((o): o is Observation => !!o);
          return (
            <li
              key={e.id}
              id={`evidence-${e.id}`}
              style={people.length > 1 ? authorEdge(colorForUser(e.createdBy, people)) : undefined}
              className={cn(
                'flex flex-col gap-2 rounded-control border bg-surface p-3 transition-colors duration-fast',
                focusedId === e.id ? 'border-accent-border bg-accent-subtle/40' : 'border-border',
              )}
            >
              <button
                type="button"
                onClick={() => onFocus(e.id)}
                className="text-left type-body-sm text-fg focus-ring rounded-xs"
                aria-label={`Show in source: ${e.content.slice(0, 80)}`}
              >
                <span className="line-clamp-4">“{e.content}”</span>
              </button>
              <div className="flex flex-wrap items-center gap-1.5 type-caption text-fg-secondary">
                {who && <Badge tone="neutral">{who}</Badge>}
                {!who && e.speaker && <span className="font-mono">{e.speaker}</span>}
                {e.startMs != null && <span className="font-mono">{formatMs(e.startMs)}</span>}
                {e.origin === 'ai' && <Badge tone="accent">From AI</Badge>}
                {people.length > 1 && (
                  <AuthorChip
                    projectId={projectId}
                    createdBy={e.createdBy}
                    origin={e.origin}
                    verb="saved this"
                  />
                )}
                {alsoBy.length > 0 && <span>Also saved by {alsoBy.join(', ')}</span>}
              </div>
              <div className="flex flex-col gap-1 border-t border-border pt-2">
                <CardLabel icon={TagIcon} label="Tags" count={e.tags.length} />
                <TagPicker
                  projectId={projectId}
                  target={{ evidenceId: e.id }}
                  tags={e.tags}
                  readOnly={readOnly}
                />
              </div>
              {linked.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-border pt-2">
                  <CardLabel icon={Lightbulb} label="Observations" count={linked.length} />
                  <ul className="flex flex-col gap-1" aria-label="Observations">
                    {linked.map((o) => (
                      <li key={o.id} className="flex items-start gap-1.5 type-caption">
                        {o.kind && <Badge tone="neutral">{OBSERVATION_KIND_LABELS[o.kind]}</Badge>}
                        <Link
                          href={`${ROUTES.project(projectId, 'observations')}#observation-${o.id}`}
                          className="min-w-0 text-accent-text hover:underline focus-ring rounded-xs"
                        >
                          {o.content}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setOpenUsage(openUsage === e.id ? null : e.id)}
                  aria-expanded={openUsage === e.id}
                  className="inline-flex items-center gap-1 type-caption text-fg-secondary hover:text-fg focus-ring rounded-xs"
                >
                  {openUsage === e.id ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  Where it’s used
                </button>
                {!readOnly && (
                  <span className="flex gap-1">
                    <IconButton
                      icon={MessageSquarePlus}
                      label="Add observation from this"
                      size="sm"
                      onClick={() => onAddObservation(e)}
                    />
                    <IconButton
                      icon={Trash2}
                      label="Remove evidence"
                      size="sm"
                      onClick={() => onDelete(e)}
                    />
                  </span>
                )}
              </div>
              {openUsage === e.id && <EvidenceUsageList projectId={projectId} evidenceId={e.id} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A small section label on an evidence card, so tags and observations are easy to spot (E2E issue #7). */
function CardLabel({
  icon: Icon,
  label,
  count,
}: {
  icon: typeof TagIcon;
  label: string;
  count: number;
}) {
  return (
    <span className="flex items-center gap-1 type-caption text-fg-secondary">
      <Icon size={12} aria-hidden="true" />
      {label}
      {count > 0 && <span className="text-fg-muted">({count})</span>}
    </span>
  );
}
