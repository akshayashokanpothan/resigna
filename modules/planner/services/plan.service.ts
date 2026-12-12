import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabasePlanRepository } from '../repositories/supabase-plan.repository';

let _repo: SupabasePlanRepository | null = null;

/** The study plan repository for the browser (RLS scopes every call to the signed-in user). */
export function planService(): SupabasePlanRepository {
  if (!_repo) _repo = new SupabasePlanRepository(createBrowserSupabaseClient());
  return _repo;
}
