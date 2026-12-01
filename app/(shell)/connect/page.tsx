import type { Metadata } from 'next';
import { ConnectApproval } from '@/modules/integrations';

export const metadata: Metadata = { title: 'Connect a plugin' };

export default function ConnectPage() {
  return <ConnectApproval code={null} />;
}
