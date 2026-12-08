import { FindingsDetail } from '@/modules/findings';

/** Static on first visit; see the note in projects/[id]/page.tsx. */
export function generateStaticParams() {
  return [];
}

export default async function FindingsPageRoute({
  params,
}: {
  params: Promise<{ id: string; pageId: string }>;
}) {
  const { id, pageId } = await params;
  return <FindingsDetail projectId={id} pageId={pageId} />;
}
