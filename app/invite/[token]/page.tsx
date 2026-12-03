import type { Metadata } from 'next';
import { InviteAccept } from '@/modules/workspace/components/InviteAccept';

export const metadata: Metadata = { title: 'Join a workspace', robots: { index: false } };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteAccept token={decodeURIComponent(token)} />;
}
