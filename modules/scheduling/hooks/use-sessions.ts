'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import type { SessionInput, StudySession } from '../types/scheduling.types';

const COLUMNS =
  'id, project_id, study_id, participant_id, title, starts_at, ends_at, time_zone, invitee_name, invitee_email, consent_note, status, meet_url, source_id, created_at';

type Row = Record<string, unknown>;

function mapRow(r: Row): StudySession {
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    studyId: r.study_id as string,
    participantId: (r.participant_id as string | null) ?? null,
    title: r.title as string,
    startsAt: r.starts_at as string,
    endsAt: r.ends_at as string,
    timeZone: r.time_zone as string,
    inviteeName: (r.invitee_name as string | null) ?? null,
    inviteeEmail: r.invitee_email as string,
    consentNote: r.consent_note as string,
    status: r.status as StudySession['status'],
    meetUrl: (r.meet_url as string | null) ?? null,
    sourceId: (r.source_id as string | null) ?? null,
    createdAt: r.created_at as string,
  };
}

/** A failed answer from the scheduling routes, with a code the screen can act on. */
export class ScheduleError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
  }
}

async function send(url: string, method: string, body?: unknown): Promise<StudySession> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as {
    session?: Row;
    error?: string;
    code?: string;
  };
  if (!res.ok || !json.session) {
    throw new ScheduleError(
      json.error ?? 'Something went wrong. Please try again.',
      json.code ?? null,
    );
  }
  return mapRow(json.session);
}

export function useSessions(projectId: string, studyId: string) {
  return useQuery({
    queryKey: queryKeys.research.sessions(projectId, studyId),
    queryFn: async () => {
      const { data, error } = await createBrowserSupabaseClient()
        .from('study_sessions')
        .select(COLUMNS)
        .eq('study_id', studyId)
        .order('starts_at', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as Row[]).map(mapRow);
    },
    enabled: !!projectId && !!studyId,
  });
}

function useRefresh(projectId: string, studyId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.research.sessions(projectId, studyId) });
}

export function useScheduleSession(projectId: string, studyId: string) {
  const refresh = useRefresh(projectId, studyId);
  return useMutation({
    mutationFn: (input: SessionInput) => send(`/api/studies/${studyId}/sessions`, 'POST', input),
    onSuccess: refresh,
  });
}

export function useRescheduleSession(projectId: string, studyId: string) {
  const refresh = useRefresh(projectId, studyId);
  return useMutation({
    mutationFn: (args: { id: string; input: SessionInput }) =>
      send(`/api/sessions/${args.id}`, 'PATCH', { action: 'reschedule', ...args.input }),
    onSuccess: refresh,
  });
}

export function useCancelSession(projectId: string, studyId: string) {
  const refresh = useRefresh(projectId, studyId);
  return useMutation({
    mutationFn: (id: string) => send(`/api/sessions/${id}`, 'DELETE'),
    onSuccess: refresh,
  });
}

export function useMarkSessionDone(projectId: string, studyId: string) {
  const refresh = useRefresh(projectId, studyId);
  return useMutation({
    mutationFn: (args: { id: string; sourceId: string | null }) =>
      send(`/api/sessions/${args.id}`, 'PATCH', { action: 'done', sourceId: args.sourceId }),
    onSuccess: refresh,
  });
}
