import { ArtifactDetailView } from './ArtifactDetailView';

/** Static on first visit; see the note in projects/[id]/page.tsx. */
export function generateStaticParams() {
  return [];
}

export default async function ArtifactPage({
  params,
}: {
  params: Promise<{ id: string; artifactId: string }>;
}) {
  const { id, artifactId } = await params;
  return <ArtifactDetailView projectId={id} artifactId={artifactId} />;
}
