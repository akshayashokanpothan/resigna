import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  loadAISettings,
  loadEligibleEvidence,
  loadEligibleSegments,
  spendThisMonth,
} from '../repositories/ai.repository';
import type { AIProvider, AITask } from '../types';
import { engineContext } from './engine-choice';
import { runTaskPipeline, type AIRunRecorder } from './pipeline';

/**
 * Runs one AI task for a project, with every guard from the AI plan:
 * AI must be on for the workspace, under its monthly cap, the input may only
 * hold evidence that passes ai_eligible_evidence(), the output must match the
 * task schema and cite only evidence it was given, and the run is recorded in
 * ai_runs (who, what, which evidence, cost; never the text).
 */
export async function runAITask<I, O>(
  supabase: SupabaseClient,
  args: {
    projectId: string;
    userId: string | null;
    task: AITask<I, O>;
    input: I;
    provider: AIProvider;
    /** Set when the task reads a source's text: its segments are checked against the consent filter. */
    sourceId?: string;
    /** Other projects whose eligible evidence the input may hold (workspace-wide Ask). */
    alsoEligibleProjectIds?: string[];
  },
) {
  const { data: project, error } = await supabase
    .from('projects')
    .select('id, workspace_id')
    .eq('id', args.projectId)
    // Background jobs use the service role, which sees projects in the trash too.
    .is('deleted_at', null)
    .maybeSingle();
  if (error || !project) throw new Error('project not found');
  const workspaceId = project.workspace_id as string;

  const recorder: AIRunRecorder = {
    async start(run) {
      const agentRunId = engineContext()?.agentRunId;
      const { data, error: insertError } = await supabase
        .from('ai_runs')
        .insert({
          project_id: args.projectId,
          workspace_id: workspaceId,
          task: run.task,
          task_version: run.taskVersion,
          provider: run.provider,
          model: 'pending',
          status: 'running',
          input_evidence_ids: run.evidenceIds,
          input_segment_ids: run.segmentIds,
          input_sha256: createHash('sha256').update(run.prompt).digest('hex'),
          triggered_by: args.userId,
          ...(agentRunId ? { agent_run_id: agentRunId } : {}),
          started_at: new Date().toISOString(),
        })
        .select('id')
        .single();
      if (insertError) throw new Error(`could not record AI run: ${insertError.message}`);
      return data.id as string;
    },
    async finish(runId, result) {
      await supabase
        .from('ai_runs')
        .update(
          result.status === 'succeeded'
            ? {
                status: 'succeeded',
                model: result.model,
                input_tokens: result.usage.inputTokens,
                output_tokens: result.usage.outputTokens,
                cache_read_tokens: result.usage.cacheReadTokens ?? null,
                cache_write_tokens: result.usage.cacheWriteTokens ?? null,
                cost_usd: result.usage.costUsd,
                output_summary: result.summary,
                finished_at: new Date().toISOString(),
              }
            : {
                status: 'failed',
                model: result.model ?? 'unknown',
                cost_usd: result.usage?.costUsd ?? null,
                error_message: result.error,
                finished_at: new Date().toISOString(),
              },
        )
        .eq('id', runId);
    },
  };

  return runTaskPipeline({
    task: args.task,
    input: args.input,
    provider: args.provider,
    recorder,
    guards: {
      settings: () => loadAISettings(supabase, workspaceId),
      spend: () => spendThisMonth(supabase, workspaceId),
      eligibleEvidenceIds: async () => {
        const projectIds = [args.projectId, ...(args.alsoEligibleProjectIds ?? [])];
        const lists = await Promise.all(projectIds.map((id) => loadEligibleEvidence(supabase, id)));
        return new Set(lists.flat().map((e) => e.evidenceId));
      },
      eligibleSegmentIds: async () =>
        args.sourceId
          ? new Set((await loadEligibleSegments(supabase, args.sourceId)).map((s) => s.segmentId))
          : new Set<string>(),
    },
  });
}
