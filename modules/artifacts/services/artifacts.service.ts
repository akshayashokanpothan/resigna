import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseArtifactsRepository } from '../repositories/supabase-artifacts.repository';

let _repo: SupabaseArtifactsRepository | null = null;

/** The artifacts repository for the browser (RLS scopes every call to the signed-in user). */
export function artifactsService(): SupabaseArtifactsRepository {
  if (!_repo) _repo = new SupabaseArtifactsRepository(createBrowserSupabaseClient());
  return _repo;
}
