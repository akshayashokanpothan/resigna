import type { Metadata } from 'next';
import { GuestInviteAccept } from '@/modules/collaboration/components/GuestInviteAccept';

export const metadata: Metadata = { title: 'Open a shared project', robots: { index: false } };

export default async function GuestInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <GuestInviteAccept token={decodeURIComponent(token)} />;
}
