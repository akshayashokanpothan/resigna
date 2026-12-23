import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';
import { hasApiSigningKey, mintUserJwt } from '@/modules/integrations/server/jwt.server';

export type Row = Record<string, unknown>;

/** An answer for the page: what went wrong in plain words, with an HTTP status. */
export class RunError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/** Rows of a query, or a throw that says which one failed. */
export async function rows(
  query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
  what: string,
): Promise<Row[]> {
  const { data, error } = await query;
  if (error) throw new Error(`${what}: ${error.message}`);
  return (data ?? []) as Row[];
}

export async function must(
  query: PromiseLike<{ error: { message: string } | null }>,
  what: string,
): Promise<void> {
  const { error } = await query;
  if (error) throw new Error(`${what}: ${error.message}`);
}

/**
 * The client a run works with: the person who started it, through row-level security, with a token
 * marked as R-Agent's. The database (migration 0059) refuses to let that token accept, publish,
 * share or change anything a person decided. A fresh five-minute token is made for each request,
 * so losing access takes effect on the next one.
 */
export function agentClient(userId: string): SupabaseClient {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => mintUserJwt(userId, Date.now(), { actor: 'agent' }),
  });
}

/** Runs need the signing key: without it there is no safe way to act as a person. */
export const agentReady = hasApiSigningKey;

export async function logEvent(
  supabase: SupabaseClient,
  run: { id: string; projectId: string },
  title: string,
  detail?: string | null,
  userId?: string,
): Promise<void> {
  await must(
    supabase.from('agent_run_events').insert({
      run_id: run.id,
      project_id: run.projectId,
      title: title.slice(0, 200),
      detail: detail?.slice(0, 1000) ?? null,
      user_id: userId ?? null,
    }),
    'write the run log',
  );
}
