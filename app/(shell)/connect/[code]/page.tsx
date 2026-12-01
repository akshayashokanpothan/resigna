import type { Metadata } from 'next';
import { ConnectApproval } from '@/modules/integrations';

export const metadata: Metadata = { title: 'Connect a plugin' };

export default async function ConnectCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <ConnectApproval code={decodeURIComponent(code)} />;
}
