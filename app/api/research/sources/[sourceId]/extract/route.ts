import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { queueExtractSource } from '@/modules/jobs/dispatch.server';

/** Inline extraction of a large PDF can take a while; Inngest runs don't use this time. */
export const maxDuration = 60;

/**
 * Starts reading a source's text (POST). The caller must be able to see the
 * source (RLS). Returns the job; when jobs run inline, it has already finished.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ sourceId: string }> }) {
  const { sourceId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const { data: source, error } = await supabase
    .from('research_sources')
    .select('id, project_id')
    .eq('id', sourceId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Could not load the source.' }, { status: 500 });
  if (!source) return NextResponse.json({ error: 'Source not found.' }, { status: 404 });

  try {
    const job = await queueExtractSource(supabase, {
      projectId: source.project_id as string,
      sourceId,
      userId,
    });
    return NextResponse.json({ job }, { status: job.status === 'failed' ? 422 : 202 });
  } catch (e) {
    console.error('[extract] could not queue', sourceId, e);
    return NextResponse.json({ error: 'Could not start reading this source.' }, { status: 500 });
  }
}
