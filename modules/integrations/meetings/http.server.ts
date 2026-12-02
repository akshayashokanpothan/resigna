import 'server-only';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { NotConfiguredError, ReconnectError, type ConnectionRow } from './meetings.server';

/** The signed-in user's client and id, or a 401 answer. */
export async function signedIn() {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return { supabase, userId: typeof userId === 'string' ? userId : null };
}

export const unauthorized = () =>
  NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

/** One of the caller's own connections (RLS: owner only). */
export async function ownConnection(
  supabase: Awaited<ReturnType<typeof signedIn>>['supabase'],
  id: string,
): Promise<ConnectionRow | null> {
  const { data } = await supabase
    .from('meeting_connections')
    .select(
      'id, user_id, provider, account_id, status, auto_project_id, auto_study_id, auto_title_filter',
    )
    .eq('id', id)
    .maybeSingle();
  return (data as ConnectionRow | null) ?? null;
}

/** Errors as answers people can act on. */
export function failure(error: unknown, what: string) {
  if (error instanceof ReconnectError) {
    return NextResponse.json(
      { error: `${error.message} Reconnect it in Settings → Integrations.`, code: 'reconnect' },
      { status: 409 },
    );
  }
  if (error instanceof NotConfiguredError) {
    return NextResponse.json({ error: error.message, code: 'not_configured' }, { status: 503 });
  }
  console.error(`[meetings] ${what}`, error);
  return NextResponse.json(
    { error: error instanceof Error ? error.message : `Could not ${what}.` },
    { status: 502 },
  );
}
