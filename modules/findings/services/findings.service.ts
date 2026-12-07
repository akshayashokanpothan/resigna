import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseFindingsRepository } from '../repositories/supabase-findings.repository';

let _repo: SupabaseFindingsRepository | null = null;

/** The Findings pages repository for the browser (RLS scopes every call to the signed-in user). */
export function findingsService(): SupabaseFindingsRepository {
  if (!_repo) _repo = new SupabaseFindingsRepository(createBrowserSupabaseClient());
  return _repo;
}
