import 'server-only';
import { NextResponse } from 'next/server';
import { env } from '@/config/env';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/** The signed-in user's client and id. */
export async function signedInUser() {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  const meta = (data?.claims?.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (typeof meta.name === 'string' && meta.name) ||
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof data?.claims?.email === 'string' ? data.claims.email : 'Someone');
  return { supabase, userId: typeof sub === 'string' ? sub : null, name: String(name) };
}

export const inviteLink = (token: string) => `${env.NEXT_PUBLIC_APP_URL}/invite/${token}`;

/** Database refusals as answers with the right status. */
export function inviteFailure(message: string | undefined) {
  const m = (message ?? '').toLowerCase();
  const status = m.includes('people_limit')
    ? 402
    : m.includes('already_')
      ? 409
      : m.includes('only workspace owners') || m.includes('insufficient')
        ? 403
        : m.includes('invalid')
          ? 422
          : m.includes('not found')
            ? 404
            : 500;
  return NextResponse.json({ error: message ?? 'Could not invite.' }, { status });
}
