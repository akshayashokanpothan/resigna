'use client';

import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { runApi, runRepository } from '../services/run.service';
import type { ReviewDecision, ReviewKind, RunAction, RunDetail } from '../types/run.types';

const keys = queryKeys.agent;
const POLL_WORKING_MS = 2_000;
const POLL_LIST_MS = 15_000;

/** The workspace's runs, for Home, the R-Agent page and the sidebar count. */
export function useAgentRuns(workspaceId: string | undefined) {
  return useQuery({
    queryKey: keys.runs(workspaceId ?? ''),
    queryFn: () => runRepository().list(workspaceId!),
    enabled: !!workspaceId,
    // Only look again while something is moving.
    refetchInterval: (q) =>
      q.state.data?.some((r) => r.status === 'working') ? POLL_LIST_MS : false,
  });
}

export function useAgentRun(runId: string | undefined) {
  return useQuery({
    queryKey: keys.run(runId ?? ''),
    queryFn: () => runRepository().get(runId!),
    enabled: !!runId,
    refetchInterval: (q) => (q.state.data?.status === 'working' ? POLL_WORKING_MS : false),
  });
}

export function useRunPlan(projectId: string | undefined, studyId: string | undefined) {
  return useQuery({
    queryKey: keys.plan(studyId ?? ''),
    queryFn: () => runApi.plan(projectId!, studyId!),
    enabled: !!projectId && !!studyId,
    // Consent or interviews may have changed since the last look.
    staleTime: 0,
  });
}

export function useRunReview(runId: string, step: ReviewKind) {
  return useQuery({
    queryKey: keys.review(runId, step),
    queryFn: () => runApi.review(runId, step),
    staleTime: 0,
    // A refetch while someone is ticking would move the list under them.
    refetchOnWindowFocus: false,
  });
}

function useRefreshRuns(runId?: string) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['agent', 'runs'] }),
      ...(runId ? [client.invalidateQueries({ queryKey: keys.run(runId) })] : []),
    ]);
}

const showError = (e: Error) => toast.error(e.message);

export function useStartRun() {
  const refresh = useRefreshRuns();
  return useMutation({ mutationFn: runApi.start, onSuccess: refresh, onError: showError });
}

export function useChangeRun(runId: string) {
  const refresh = useRefreshRuns(runId);
  return useMutation({
    mutationFn: (action: RunAction) => runApi.change(runId, action),
    onError: showError,
    onSettled: refresh,
  });
}

export function useDecideRun(runId: string) {
  const refresh = useRefreshRuns(runId);
  const client = useQueryClient();
  return useMutation({
    mutationFn: (decision: ReviewDecision) => runApi.decide(runId, decision),
    onError: showError,
    onSettled: async () => {
      await refresh();
      // Accepted research shows up on every research page.
      await client.invalidateQueries({ queryKey: ['research'] });
    },
  });
}

/** Takes the suggested wording of a finding, or keeps the person's own. */
export function useAnswerClaim(runId: string) {
  const refresh = useRefreshRuns(runId);
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answer: { insightId: string; use: boolean }) => runApi.answerClaim(runId, answer),
    onSuccess: (_, { use }) =>
      toast.success(
        use
          ? 'Wording changed. The introduction was written before this: read it once more on the findings page.'
          : 'Your wording stays.',
      ),
    onError: showError,
    onSettled: async (_, _e, { use }) => {
      await refresh();
      if (use) await client.invalidateQueries({ queryKey: ['research'] });
    },
  });
}

/** Quotes by id, loaded when someone asks to read them. */
export function useQuotes(ids: string[], enabled: boolean) {
  return useQuery({
    queryKey: keys.quotes(ids),
    queryFn: () => runRepository().quotes(ids),
    enabled: enabled && ids.length > 0,
  });
}

/** Tickets a run made, with the status Resigna last saw in Linear. */
export function useRunTickets(ids: string[]) {
  return useQuery({
    queryKey: keys.tickets(ids),
    queryFn: () => runRepository().tickets(ids),
    enabled: ids.length > 0,
  });
}

/** Failed calls in a row before the page stops asking and says so. */
const MAX_FAILURES = 3;
const BUSY_WAIT_MS = 3_000;

/**
 * Without a background worker, the open run page asks for one piece of work after another. It
 * stops when the run waits, ends or is paused, and when the page closes.
 */
export function useInlineRunner(run: RunDetail | null | undefined, canEdit: boolean) {
  const client = useQueryClient();
  const runId = run?.id;
  const active = run?.runner === 'inline' && run.status === 'working' && canEdit;

  useEffect(() => {
    if (!active || !runId) return;
    let open = true;
    let failures = 0;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      while (open) {
        try {
          const { state } = await runApi.advance(runId);
          failures = 0;
          if (state === 'waiting' || state === 'ended') break;
          if (state === 'busy') await pause(BUSY_WAIT_MS);
        } catch (e) {
          failures++;
          if (failures >= MAX_FAILURES) {
            if (open) toast.error((e as Error).message);
            break;
          }
          await pause(BUSY_WAIT_MS);
        }
        if (open) void client.invalidateQueries({ queryKey: keys.run(runId) });
      }
      await client.invalidateQueries({ queryKey: ['agent'] });
    })();
    return () => {
      open = false;
    };
  }, [active, runId, client]);
}
