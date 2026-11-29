import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseKnowledgeRepository } from '../repositories/supabase-knowledge.repository';

let _repo: SupabaseKnowledgeRepository | null = null;

/** The knowledge repository for the browser (RLS scopes every call to the signed-in user). */
export function knowledgeService(): SupabaseKnowledgeRepository {
  if (!_repo) _repo = new SupabaseKnowledgeRepository(createBrowserSupabaseClient());
  return _repo;
}
