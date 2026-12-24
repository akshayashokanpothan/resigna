'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import type {
  Applicant,
  ApplicantStatus,
  Fit,
  Screener,
  ScreenerQuestion,
} from '../types/recruitment.types';

type Row = Record<string, unknown>;

function mapScreener(r: Row): Screener {
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    studyId: r.study_id as string,
    token: r.token as string,
    intro: r.intro as string,
    consentText: r.consent_text as string,
    questions: (r.questions as ScreenerQuestion[]) ?? [],
    status: r.status as Screener['status'],
  };
}

function mapApplicant(r: Row): Applicant {
  return {
    id: r.id as string,
    name: r.name as string,
    email: r.email as string,
    answers: (r.answers as Record<string, string>) ?? {},
    fit: r.fit as Fit,
    status: r.status as ApplicantStatus,
    createdAt: r.created_at as string,
  };
}

const SCREENER_COLUMNS = 'id, project_id, study_id, token, intro, consent_text, questions, status';

/** The study's screener, or null when it has none. Editors only (RLS). */
export function useScreener(projectId: string, studyId: string) {
  return useQuery({
    queryKey: queryKeys.research.screener(projectId, studyId),
    queryFn: async () => {
      const { data, error } = await createBrowserSupabaseClient()
        .from('study_screeners')
        .select(SCREENER_COLUMNS)
        .eq('study_id', studyId)
        .maybeSingle();
      if (error) throw error;
      return data ? mapScreener(data as Row) : null;
    },
    enabled: !!projectId && !!studyId,
  });
}

export function useApplicants(projectId: string, studyId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.research.applicants(projectId, studyId),
    queryFn: async () => {
      const { data, error } = await createBrowserSupabaseClient()
        .from('screener_responses')
        .select('id, name, email, answers, fit, status, created_at')
        .eq('study_id', studyId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as Row[]).map(mapApplicant);
    },
    enabled: enabled && !!projectId && !!studyId,
    refetchInterval: 60_000,
  });
}

export interface ScreenerInput {
  intro: string;
  consentText: string;
  questions: ScreenerQuestion[];
  status: 'open' | 'closed';
}

export function useSaveScreener(projectId: string, studyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      existing: Screener | null;
      userId: string;
      input: ScreenerInput;
    }) => {
      const supabase = createBrowserSupabaseClient();
      const row = {
        intro: args.input.intro,
        consent_text: args.input.consentText,
        questions: args.input.questions,
        status: args.input.status,
      };
      const { error } = args.existing
        ? await supabase.from('study_screeners').update(row).eq('id', args.existing.id)
        : await supabase
            .from('study_screeners')
            .insert({ ...row, project_id: projectId, study_id: studyId, created_by: args.userId });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.research.screener(projectId, studyId),
      });
      toast.success('Screener saved');
    },
    onError: (error) => toast.error('Could not save the screener. Please try again.', error),
  });
}

export function useMoveApplicant(projectId: string, studyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; status: ApplicantStatus }) => {
      const { error } = await createBrowserSupabaseClient()
        .from('screener_responses')
        .update({ status: args.status })
        .eq('id', args.id);
      if (error) throw error;
    },
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: queryKeys.research.applicants(projectId, studyId),
      }),
    onError: (error) => toast.error('Could not update the applicant. Please try again.', error),
  });
}
