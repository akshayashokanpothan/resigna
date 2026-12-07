'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { SupabaseSurveyRepository } from './survey.repository';

let _repo: SupabaseSurveyRepository | null = null;
function surveyService(): SupabaseSurveyRepository {
  if (!_repo) _repo = new SupabaseSurveyRepository(createBrowserSupabaseClient());
  return _repo;
}

export function useSurvey(projectId: string, sourceId: string) {
  return useQuery({
    queryKey: queryKeys.research.survey(projectId, sourceId),
    queryFn: () => surveyService().get(sourceId),
    enabled: !!sourceId,
  });
}

export function useImportSurvey(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<SupabaseSurveyRepository['importSurvey']>[0]) =>
      surveyService().importSurvey(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.research.project(projectId) });
      toast.success('Survey imported');
    },
    onError: (error: Error) =>
      toast.error('Could not import the survey. Nothing was saved.', error),
  });
}
