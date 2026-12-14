import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseCollaborationRepository } from '../repositories/supabase-collaboration.repository';

let _repo: SupabaseCollaborationRepository | null = null;

/** Guests and project people for the browser (every call is checked by RLS and the database). */
export function collaborationService(): SupabaseCollaborationRepository {
  if (!_repo) _repo = new SupabaseCollaborationRepository(createBrowserSupabaseClient());
  return _repo;
}
