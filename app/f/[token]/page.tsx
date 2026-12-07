import type { Metadata } from 'next';
import { currentVisitorHash } from '@/lib/findings-visitor';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { FindingsGone } from '@/modules/findings/shared';
import type { PublicResult } from '@/modules/findings/shared';
import { PublicFindings } from './PublicFindings';

/** Findings links are private by default: never indexed, never cached between people. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Findings',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function FindingsLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('findings_public', {
    p_token: token,
    p_passcode: null,
    p_visitor: await currentVisitorHash(),
  });
  // An unknown, turned-off or expired link and a failed call look the same: not found.
  if (error || !data) return <FindingsGone />;
  return <PublicFindings token={token} initial={data as PublicResult} />;
}
