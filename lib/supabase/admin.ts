import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';

/**
 * Service-role Supabase client for background jobs, which run without a
 * signed-in user. It bypasses RLS, so only job handlers use it, and every
 * query they make is scoped by the job's own project id.
 * Needs SUPABASE_SECRET_KEY (server only, never NEXT_PUBLIC_).
 */
export function hasAdminSupabase(): boolean {
  return Boolean(process.env.SUPABASE_SECRET_KEY);
}

let _admin: SupabaseClient | null = null;

export function createAdminSupabaseClient(): SupabaseClient {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('SUPABASE_SECRET_KEY is not set');
  if (!_admin) {
    _admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _admin;
}
