'use client';

import { useMemo } from 'react';
import { ArtifactDetail } from '@/modules/artifacts';
import { useParticipants } from '@/modules/research';

/** Client view for /projects/[id]/artifacts/[artifactId]: adds participant codes for quotes. */
export function ArtifactDetailView({
  projectId,
  artifactId,
}: {
  projectId: string;
  artifactId: string;
}) {
  const participants = useParticipants(projectId);
  const labels = useMemo(
    () => new Map((participants.data ?? []).map((p) => [p.id, p.label])),
    [participants.data],
  );
  return (
    <ArtifactDetail projectId={projectId} artifactId={artifactId} participantLabels={labels} />
  );
}
