'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { meetingsClient, summarizeImport, type AutoImportSettings } from './client';

const keys = queryKeys.integrations;

/** The signed-in person's meeting accounts (Google, Zoom, Microsoft). */
export function useMeetingConnections(enabled = true) {
  return useQuery({
    queryKey: keys.meetingConnections(),
    queryFn: () => meetingsClient.listConnections(),
    enabled,
  });
}

/** Which providers this server is set up for. */
export function useMeetingSetup(enabled = true) {
  return useQuery({
    queryKey: keys.meetingSetup(),
    queryFn: () => meetingsClient.setup(),
    staleTime: 10 * 60 * 1000,
    enabled,
  });
}

/** Meetings from the last 30 days on one account, with what's already in the project. */
export function useMeetingList(connectionId: string | null, projectId: string) {
  return useQuery({
    queryKey: keys.meetings(connectionId ?? '', projectId),
    queryFn: () => meetingsClient.meetings(connectionId!, projectId),
    enabled: !!connectionId,
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function useMeetingConnectionActions() {
  const queryClient = useQueryClient();
  const settle = () => void queryClient.invalidateQueries({ queryKey: keys.meetingConnections() });
  return {
    disconnect: useMutation({
      mutationFn: (id: string) => meetingsClient.disconnect(id),
      onSuccess: () => {
        settle();
        toast.success('Account disconnected');
      },
      onError: (error: Error) => toast.error('Could not disconnect. Please try again.', error),
    }),
    saveAutoImport: useMutation({
      mutationFn: ({ id, settings }: { id: string; settings: AutoImportSettings }) =>
        meetingsClient.saveAutoImport(id, settings),
      onSuccess: () => {
        settle();
        toast.success('Daily import saved');
      },
      onError: (error: Error) =>
        toast.error('Could not save the daily import. Please try again.', error),
    }),
  };
}

export function useImportMeetings(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      connectionId,
      studyId,
      externalIds,
    }: {
      connectionId: string;
      studyId: string;
      externalIds: string[];
    }) => meetingsClient.importMeetings(connectionId, { projectId, studyId, externalIds }),
    onSuccess: (results, { connectionId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.research.project(projectId) });
      void queryClient.invalidateQueries({ queryKey: keys.meetings(connectionId, projectId) });
      const summary = summarizeImport(results);
      if (summary.tone === 'error') toast.error(summary.message);
      else toast.success(summary.message);
    },
    onError: (error: Error) => {
      void queryClient.invalidateQueries({ queryKey: keys.meetingConnections() });
      toast.error(error.message, error);
    },
  });
}

/** Schedule upcoming meetings to be imported once they are over, or stop waiting for one. */
export function useScheduleMeetings(projectId: string) {
  const queryClient = useQueryClient();
  const refresh = (connectionId: string) =>
    void queryClient.invalidateQueries({ queryKey: keys.meetings(connectionId, projectId) });
  return {
    schedule: useMutation({
      mutationFn: ({
        connectionId,
        studyId,
        eventIds,
      }: {
        connectionId: string;
        studyId: string;
        eventIds: string[];
      }) => meetingsClient.scheduleMeetings(connectionId, { projectId, studyId, eventIds }),
      onSuccess: (count, { connectionId }) => {
        refresh(connectionId);
        toast.success(
          count === 1
            ? 'Scheduled. It will be imported after the meeting ends.'
            : `${count} meetings scheduled. Each is imported after it ends.`,
        );
      },
      onError: (error: Error) => toast.error(error.message, error),
    }),
    cancel: useMutation({
      mutationFn: ({ connectionId, scheduledId }: { connectionId: string; scheduledId: string }) =>
        meetingsClient.cancelScheduled(connectionId, scheduledId),
      onSuccess: (_, { connectionId }) => {
        refresh(connectionId);
        toast.success('Import cancelled');
      },
      onError: (error: Error) => toast.error('Could not cancel. Please try again.', error),
    }),
  };
}
