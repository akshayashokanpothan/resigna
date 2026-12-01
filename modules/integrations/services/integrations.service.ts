import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseApiTokensRepository } from '../repositories/supabase-api-tokens.repository';

let _repo: SupabaseApiTokensRepository | null = null;

/** API tokens for the browser (RLS scopes every call to the signed-in user). */
export function apiTokensService(): SupabaseApiTokensRepository {
  if (!_repo) _repo = new SupabaseApiTokensRepository(createBrowserSupabaseClient());
  return _repo;
}
