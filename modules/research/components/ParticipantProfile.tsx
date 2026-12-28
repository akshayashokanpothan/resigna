'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Pencil, UserRound } from '@/shared/icons';
import { ParticipantEvidenceList, useParticipantEvidence } from '@/modules/knowledge';
import { useProject } from '@/modules/projects';
import { Badge } from '@/shared/components/Badge';
import { buttonVariants } from '@/shared/components/Button';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { Notification } from '@/shared/components/Notification';
import { IconButton } from '@/shared/components/IconButton';
import { PropertyGroup, PropertyPanel, PropertyRow } from '@/shared/components/PropertyPanel';
import { PageActions } from '@/modules/shell';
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
      <div className="px-6 py-8 lg:px-12" role="status">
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
    <>
      {!readOnly && (
        <PageActions>
          <IconButton
            icon={Pencil}
            label="Edit participant"
            size="sm"
            onClick={() => setEditing(true)}
          />
        </PageActions>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 px-6 py-8 lg:px-12">
          <div className="mx-auto flex max-w-3xl flex-col gap-6">
            <div className="flex flex-col gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs text-fg-secondary">
                <UserRound size={13} aria-hidden="true" />
                Participant
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono type-heading-lg text-fg">{participant.label}</h1>
                <Badge tone={consent.tone} dot>
                  {consent.label}
                </Badge>
              </div>
            </div>

            {participant.consentStatus === 'withdrawn' && (
              <Notification tone="danger" title={`${participant.label} withdrew consent`}>
                Their evidence is kept out of analysis and never sent to AI. You can delete them
                with all their data from the project’s Participants tab.
              </Notification>
            )}
            {participant.consentStatus === 'limited' && (
              <Notification tone="warning" title="Limited consent">
                AI leaves their evidence out unless a study allows it.
                {participant.consentNotes ? ` Notes: ${participant.consentNotes}` : ''}
              </Notification>
            )}

            <section aria-labelledby="participant-evidence" className="flex flex-col gap-2">
              <h2 id="participant-evidence" className="text-[13px] font-medium text-fg">
                Evidence
              </h2>
              <div className="overflow-hidden rounded-control border border-border bg-canvas/40">
                <ParticipantEvidenceList
                  projectId={projectId}
                  participantId={participantId}
                  readOnly={readOnly}
                />
              </div>
            </section>
          </div>
        </div>

        <PropertyPanel label="Profile">
          <PropertyGroup title="Profile">
            <PropertyRow label="Consent">
              <Badge tone={consent.tone} dot>
                {consent.label}
              </Badge>
            </PropertyRow>
            {attributes.length === 0 ? (
              <p className="py-1 text-[13px] text-fg-secondary">No attributes yet.</p>
            ) : (
              attributes.map(([key, value]) => (
                <PropertyRow key={key} label={key}>
                  {value}
                </PropertyRow>
              ))
            )}
          </PropertyGroup>
          <section className="rounded-control border border-border bg-canvas/40 p-3">
            <h2 className="mb-1.5 text-xs font-medium text-fg-secondary">Participation</h2>
            {history.length === 0 ? (
              <p className="text-[13px] text-fg-secondary">
                No sources linked to {participant.label} yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {history.map(({ study, sources: list }) => (
                  <li key={study.id}>
                    <Link
                      href={ROUTES.study(projectId, study.id)}
                      className="rounded-xs text-[13px] font-medium text-fg hover:text-accent-text focus-ring"
                    >
                      {study.title}
                    </Link>
                    <ul className="mt-1 flex flex-col gap-1">
                      {list.map((s) => (
                        <li key={s.id} className="text-xs text-fg-secondary">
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
        </PropertyPanel>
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
    </>
  );
}
