import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { SupabaseFeedbackRepository } from '../repositories/supabase-feedback.repository';

let _repo: SupabaseFeedbackRepository | null = null;

export function feedbackService(): SupabaseFeedbackRepository {
  if (!_repo) _repo = new SupabaseFeedbackRepository(createBrowserSupabaseClient());
  return _repo;
}
