'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { ParticipantEvidenceList, useParticipantEvidence } from '@/modules/knowledge';
import { useProject } from '@/modules/projects';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { Notification } from '@/shared/components/Notification';
import { PageHeader } from '@/shared/components/PageHeader';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { CONSENT_META, formatDay, SOURCE_TYPE_LABELS } from '../domain/research.domain';
import { useParticipants, useSources, useStudies } from '../hooks/use-research';
import { ParticipantFormDialog } from './ParticipantFormDialog';

interface ParticipantProfileProps {
  projectId: string;
  participantId: string;
}

/** One participant: profile, consent, participation history and everything they said as evidence. */
export function ParticipantProfile({ projectId, participantId }: ParticipantProfileProps) {
  const { data: project } = useProject(projectId);
  const participants = useParticipants(projectId);
  const sources = useSources(projectId);
  const studies = useStudies(projectId);
  const evidence = useParticipantEvidence(projectId, participantId);
  const [isEditing, setEditing] = useState(false);

  const participant = participants.data?.find((p) => p.id === participantId);
  const history = useMemo(() => {
    // Their own sources, plus any source where they speak (a group session, a mapped speaker).
    const spokeIn = new Set((evidence.data ?? []).map((e) => e.sourceId));
    const theirs = (sources.data ?? []).filter(
      (s) => s.participantId === participantId || spokeIn.has(s.id),
    );
    return (studies.data ?? [])
      .map((study) => ({ study, sources: theirs.filter((s) => s.studyId === study.id) }))
      .filter((h) => h.sources.length > 0);
  }, [sources.data, studies.data, evidence.data, participantId]);

  if (participants.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-8 py-8" role="status">
        <span className="sr-only">Loading participant</span>
        <Skeleton className="mb-3 h-7 w-40" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }
  if (participants.isError) return <NetworkError onRetry={() => participants.refetch()} />;
  if (!participant) {
    return (
      <NotFound
        resource="Participant"
        action={
          <Link
            href={ROUTES.project(projectId, 'participants')}
            className={buttonVariants({ variant: 'secondary' })}
          >
            Back to participants
          </Link>
        }
      />
    );
  }

  const readOnly = project?.status === 'archived';
  const consent = CONSENT_META[participant.consentStatus];
  const attributes = Object.entries(participant.attributes);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        eyebrow="Participant"
        title={participant.label}
        meta={
          <Badge tone={consent.tone} dot>
            {consent.label}
          </Badge>
        }
        action={
          !readOnly && (
            <Button variant="secondary" leadingIcon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )
        }
      />

      {participant.consentStatus === 'withdrawn' && (
        <Notification
          tone="danger"
          title={`${participant.label} withdrew consent`}
          className="mb-6"
        >
          Their evidence is kept out of analysis and never sent to AI. You can delete them with all
          their data from the project’s Participants tab.
        </Notification>
      )}
      {participant.consentStatus === 'limited' && (
        <Notification tone="warning" title="Limited consent" className="mb-6">
          AI leaves their evidence out unless a study allows it.
          {participant.consentNotes ? ` Notes: ${participant.consentNotes}` : ''}
        </Notification>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section
          aria-labelledby="participant-evidence"
          className="min-w-0 overflow-hidden rounded-card border border-border bg-surface"
        >
          <h2
            id="participant-evidence"
            className="border-b border-border px-4 py-3 type-heading-sm text-fg"
          >
            Evidence
          </h2>
          <ParticipantEvidenceList
            projectId={projectId}
            participantId={participantId}
            readOnly={readOnly}
          />
        </section>

        <aside className="flex flex-col gap-4" aria-label="Profile">
          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="mb-2 type-label text-fg-secondary">Profile</h2>
            {attributes.length === 0 ? (
              <p className="type-body-sm text-fg-secondary">No attributes yet.</p>
            ) : (
              <dl className="flex flex-col gap-2">
                {attributes.map(([key, value]) => (
                  <div key={key}>
                    <dt className="type-caption text-fg-secondary">{key}</dt>
                    <dd className="text-sm text-fg">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
          <section className="rounded-card border border-border bg-surface p-4">
            <h2 className="mb-2 type-label text-fg-secondary">Participation</h2>
            {history.length === 0 ? (
              <p className="type-body-sm text-fg-secondary">
                No sources linked to {participant.label} yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {history.map(({ study, sources: list }) => (
                  <li key={study.id}>
                    <Link
                      href={ROUTES.study(projectId, study.id)}
                      className="rounded-xs text-sm font-medium text-accent-text hover:underline focus-ring"
                    >
                      {study.title}
                    </Link>
                    <ul className="mt-1 flex flex-col gap-1">
                      {list.map((s) => (
                        <li key={s.id} className="type-caption text-fg-secondary">
                          <Link
                            href={ROUTES.source(projectId, s.id)}
                            className="hover:text-fg hover:underline"
                          >
                            {s.title}
                          </Link>
                          {' · '}
                          {SOURCE_TYPE_LABELS[s.sourceType]}
                          {s.conductedAt && ` · ${formatDay(s.conductedAt)}`}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {!readOnly && (
        <ParticipantFormDialog
          projectId={projectId}
          open={isEditing}
          onClose={() => setEditing(false)}
          participant={participant}
          suggestedLabel={participant.label}
        />
      )}
    </div>
  );
}
