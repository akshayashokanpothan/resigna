import type { Metadata } from 'next';
import { ArtifactPrint } from '@/modules/artifacts';

export const metadata: Metadata = { title: 'Print', robots: { index: false, follow: false } };

export function generateStaticParams() {
  return [];
}

export default async function ArtifactPrintPage({
  params,
}: {
  params: Promise<{ id: string; artifactId: string }>;
}) {
  const { id, artifactId } = await params;
  return <ArtifactPrint projectId={id} artifactId={artifactId} />;
}
