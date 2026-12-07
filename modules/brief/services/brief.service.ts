import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseBriefRepository } from '../repositories/supabase-brief.repository';

let _repo: SupabaseBriefRepository | null = null;

/** The project brief repository for the browser (RLS scopes every call to the signed-in user). */
export function briefService(): SupabaseBriefRepository {
  if (!_repo) _repo = new SupabaseBriefRepository(createBrowserSupabaseClient());
  return _repo;
}
