import { NextResponse } from 'next/server';
import { currentVisitorHash } from '@/lib/findings-visitor';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/** Opens a Findings link that has a passcode. The passcode never goes in a URL. */
export async function POST(request: Request) {
  let body: { token?: unknown; passcode?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  if (typeof body.token !== 'string' || typeof body.passcode !== 'string') {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('findings_public', {
    p_token: body.token,
    p_passcode: body.passcode,
    p_visitor: await currentVisitorHash(),
  });
  if (error || !data) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
}
