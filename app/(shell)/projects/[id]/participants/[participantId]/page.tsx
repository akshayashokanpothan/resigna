import { ParticipantProfile } from '@/modules/research';

/** Static on first visit; see the note in projects/[id]/page.tsx. */
export function generateStaticParams() {
  return [];
}

export default async function ParticipantPage({
  params,
}: {
  params: Promise<{ id: string; participantId: string }>;
}) {
  const { id, participantId } = await params;
  return <ParticipantProfile projectId={id} participantId={participantId} />;
}
