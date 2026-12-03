import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseTeamRepository } from '../repositories/supabase-team.repository';

let _repo: SupabaseTeamRepository | null = null;

/** The workspace's people, for the browser (every call is checked by RLS and the database). */
export function teamService(): SupabaseTeamRepository {
  if (!_repo) _repo = new SupabaseTeamRepository(createBrowserSupabaseClient());
  return _repo;
}
