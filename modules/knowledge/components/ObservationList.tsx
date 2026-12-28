'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MoreHorizontal, Pencil, Trash2, X } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { buttonVariants } from '@/shared/components/Button';
import { IconButton } from '@/shared/components/IconButton';
import { Menu } from '@/shared/components/Menu';
import { ROUTES } from '@/shared/constants/routes';
import {
  AuthorChip,
  AuthorFilterBar,
  authorEdge,
  colorForUser,
  filterByAuthor,
  useAuthorFilter,
  useProjectPeople,
} from '@/modules/collaboration';
import { OBSERVATION_KIND_LABELS } from '../domain/knowledge.domain';
import {
  useDeleteObservation,
  useObservations,
  useUnlinkEvidence,
  useUpdateObservation,
} from '../hooks/use-knowledge';
import type { Observation } from '../types/knowledge.types';
import { ObservationDialog } from './ObservationDialog';
import { TagPicker } from './TagPicker';

interface ObservationListProps {
  projectId: string;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
}

/** A project's observations, each with the evidence it rests on (one click to the source). */
export function ObservationList({ projectId, participantLabels, readOnly }: ObservationListProps) {
  const observations = useObservations(projectId);
  const update = useUpdateObservation(projectId);
  const remove = useDeleteObservation(projectId);
  const unlink = useUnlinkEvidence(projectId);
  const [editing, setEditing] = useState<Observation | null>(null);
  const [deleting, setDeleting] = useState<Observation | null>(null);
  const { people, me } = useProjectPeople(projectId);
  const [authorFilter] = useAuthorFilter(projectId);

  if (observations.isLoading) return <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>;
  if (observations.isError) {
    return <p className="p-4 type-body-sm text-danger-text">Could not load observations.</p>;
  }
  const all = observations.data ?? [];
  const list = filterByAuthor(all, authorFilter, me);
  if (all.length === 0) {
    return (
      <EmptyState
        size="compact"
        illustration="no-research"
        title="No observations yet"
        description="Open a source, select what someone said, and choose Add observation. Each observation stays linked to its evidence."
        action={
          readOnly ? undefined : (
            <Link
              href={ROUTES.project(projectId, 'sources')}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Go to Sources
            </Link>
          )
        }
      />
    );
  }

  return (
    <>
      <AuthorFilterBar
        projectId={projectId}
        items={all}
        className="border-b border-border px-4 py-2"
      />
      {list.length === 0 && (
        <p className="p-4 type-body-sm text-fg-secondary">Nothing here from this person yet.</p>
      )}
      <ul role="list" aria-label="Observations" className="flex flex-col">
        {list.map((o) => {
          const participants = new Set(o.evidence.map((e) => e.participantId).filter(Boolean));
          return (
            <li
              key={o.id}
              id={`observation-${o.id}`}
              style={people.length > 1 ? authorEdge(colorForUser(o.createdBy, people)) : undefined}
              className="flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0 target:bg-accent-subtle/30"
            >
              <div className="flex items-start gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="type-body text-fg">{o.content}</p>
                  <span className="flex flex-wrap items-center gap-2 type-caption text-fg-secondary">
                    {o.kind && <Badge tone="neutral">{OBSERVATION_KIND_LABELS[o.kind]}</Badge>}
                    {o.origin === 'ai' && <Badge tone="accent">From AI</Badge>}
                    {people.length > 1 && (
                      <AuthorChip projectId={projectId} createdBy={o.createdBy} origin={o.origin} />
                    )}
                    <span>
                      {o.evidence.length} {o.evidence.length === 1 ? 'piece' : 'pieces'} of evidence
                      {participants.size > 0 &&
                        ` · ${participants.size} ${participants.size === 1 ? 'participant' : 'participants'}`}
                    </span>
                  </span>
                </div>
                {!readOnly && (
                  <Menu
                    label={`Actions for observation`}
                    align="end"
                    items={[
                      { id: 'edit', label: 'Edit', icon: Pencil, onSelect: () => setEditing(o) },
                      {
                        id: 'delete',
                        label: 'Delete',
                        icon: Trash2,
                        destructive: true,
                        onSelect: () => setDeleting(o),
                      },
                    ]}
                    trigger={(props) => (
                      <IconButton
                        {...props}
                        icon={MoreHorizontal}
                        label="Actions for observation"
                        tooltipSide="left"
                      />
                    )}
                  />
                )}
              </div>
              <TagPicker
                projectId={projectId}
                target={{ observationId: o.id }}
                tags={o.tags}
                readOnly={readOnly}
              />
              {o.evidence.length > 0 && (
                <ul
                  className="flex flex-col gap-1.5 border-l-2 border-border pl-3"
                  aria-label="Evidence"
                >
                  {o.evidence.map((e) => (
                    <li key={e.linkId} className="group flex items-start gap-2 type-body-sm">
                      <Link
                        href={ROUTES.source(projectId, e.sourceId, e.evidenceId)}
                        className="min-w-0 flex-1 rounded-xs text-fg-secondary hover:text-fg focus-ring"
                      >
                        <span className="line-clamp-2">“{e.content}”</span>
                        <span className="type-caption text-fg-muted">
                          {e.participantId && participantLabels.get(e.participantId)
                            ? `${participantLabels.get(e.participantId)} · `
                            : ''}
                          {e.sourceTitle}
                          {e.stance !== 'supports' && ` · ${e.stance}`}
                        </span>
                      </Link>
                      {!readOnly && (
                        <IconButton
                          icon={X}
                          size="sm"
                          label="Unlink this evidence"
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                          onClick={() => unlink.mutate(e.linkId)}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <ObservationDialog
        open={!!editing}
        observation={editing ?? undefined}
        onClose={() => setEditing(null)}
        isPending={update.isPending}
        onSave={async (input) => {
          if (editing) await update.mutateAsync({ id: editing.id, input });
        }}
      />
      <ConfirmDeleteDialog
        open={!!deleting}
        title="Delete this observation?"
        description="Its evidence stays in the sources. You can't undo this."
        confirmLabel="Delete observation"
        isPending={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id).catch(() => undefined);
          setDeleting(null);
        }}
      />
    </>
  );
}
