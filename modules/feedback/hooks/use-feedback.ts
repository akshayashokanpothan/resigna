'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { feedbackService } from '../services/feedback.service';
import type { NewIssueReport } from '../types/feedback.types';

/** Reports this person may see (their own, plus their workspace's for owners and admins). */
export function useIssueReports() {
  return useQuery({
    queryKey: queryKeys.feedback.reports(),
    queryFn: () => feedbackService().list(),
  });
}

export function useSubmitIssue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NewIssueReport) => feedbackService().submit(input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.feedback.reports() }),
    onError: (error) => toast.error('Could not send your report. Please try again.', error),
  });
}
