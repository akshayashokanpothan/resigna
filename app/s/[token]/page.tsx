import type { Metadata } from 'next';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { fromShared, SharedArtifactGone, SharedArtifactPage } from '@/modules/artifacts/shared';

/** Share links are private by default: never indexed, never cached between people. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shared artifact',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('shared_artifact', { p_token: token });
  if (error || !data) return <SharedArtifactGone />;
  return <SharedArtifactPage shared={fromShared(data)} />;
}
