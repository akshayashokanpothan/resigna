import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseKnowledgeRepository } from '../repositories/supabase-knowledge.repository';
import { SupabaseLibraryRepository } from '../repositories/supabase-library.repository';

let _repo: SupabaseKnowledgeRepository | null = null;

/** The knowledge repository for the browser (RLS scopes every call to the signed-in user). */
export function knowledgeService(): SupabaseKnowledgeRepository {
  if (!_repo) _repo = new SupabaseKnowledgeRepository(createBrowserSupabaseClient());
  return _repo;
}

let _library: SupabaseLibraryRepository | null = null;

/** Reads for the Research page start screen and its "See all" lists. */
export function libraryService(): SupabaseLibraryRepository {
  if (!_library) _library = new SupabaseLibraryRepository(createBrowserSupabaseClient());
  return _library;
}
