'use client';

import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import type { InsightTicket, LinearTeamOption } from '../types/actions.types';

const COLUMNS =
  'id, project_id, insight_id, tool, external_id, identifier, url, title, state_name, stage, last_synced_at, created_at';

type Row = Record<string, unknown>;

export function mapTicket(r: Row): InsightTicket {
  return {
    id: r.id as string,
    projectId: (r.projectId ?? r.project_id) as string,
    insightId: (r.insightId ?? r.insight_id) as string,
    tool: r.tool as InsightTicket['tool'],
    externalId: (r.externalId ?? r.external_id) as string,
    identifier: ((r.identifier as string | null) ?? null) || null,
    url: r.url as string,
    title: r.title as string,
    stateName: ((r.stateName ?? r.state_name) as string | null) ?? null,
    stage: r.stage as InsightTicket['stage'],
    lastSyncedAt: ((r.lastSyncedAt ?? r.last_synced_at) as string | null) ?? null,
    createdAt: (r.createdAt ?? r.created_at) as string,
  };
}

/** A failed answer from the ticket routes, with a code the screen can act on. */
export class TicketError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
  }
}

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok)
    throw new TicketError(
      json.error ?? 'Something went wrong. Please try again.',
      json.code ?? null,
    );
  return json;
}

const REFRESH_AFTER_MS = 10 * 60_000;

/** An insight's tickets. Their status is refreshed from Linear when the saved one is over ten minutes old. */
export function useInsightTickets(projectId: string, insightId: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.research.insightTickets(projectId, insightId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await createBrowserSupabaseClient()
        .from('insight_tickets')
        .select(COLUMNS)
        .eq('insight_id', insightId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as Row[]).map(mapTicket);
    },
  });
  const tickets = query.data;
  useEffect(() => {
    const stale = tickets?.some(
      (t) =>
        t.stage !== 'done' &&
        t.stage !== 'cancelled' &&
        (!t.lastSyncedAt || Date.now() - new Date(t.lastSyncedAt).getTime() > REFRESH_AFTER_MS),
    );
    if (!stale) return;
    let cancelled = false;
    post<{ tickets: Row[]; stale?: boolean }>(`/api/insights/${insightId}/tickets/refresh`)
      .then((r) => {
        // A failed refresh keeps the saved status; setting it again would only trigger another try.
        if (!cancelled && !r.stale) queryClient.setQueryData(key, r.tickets.map(mapTicket));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tickets, insightId, queryClient, key]);
  return query;
}

export function useLinearTeams(enabled: boolean) {
  return useQuery({
    queryKey: ['linear', 'teams'] as const,
    enabled,
    retry: false,
    queryFn: async () => {
      const res = await fetch('/api/actions/linear/teams');
      const json = (await res.json().catch(() => ({}))) as {
        teams?: LinearTeamOption[];
        error?: string;
        code?: string;
      };
      if (!res.ok || !json.teams) {
        throw new TicketError(json.error ?? 'Could not load your Linear teams.', json.code ?? null);
      }
      return json.teams;
    },
  });
}

export function useCreateTicket(projectId: string, insightId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { teamId: string; includeQuotes: boolean; note: string }) =>
      post<{ ticket: Row }>(`/api/insights/${insightId}/ticket`, input).then((r) =>
        mapTicket(r.ticket),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.research.insightTickets(projectId, insightId),
      }),
  });
}
