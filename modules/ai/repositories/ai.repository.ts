import type { SupabaseClient } from '@supabase/supabase-js';
import { withoutOffLimits, type AiBrief } from '@/modules/brief/domain/brief-context';
import { deepRunsLimit } from '../deep';
import { checkClaimsV1 } from '../tasks/check-claims.v1';
import {
  DEFAULT_AI_SETTINGS,
  type AgentDefaults,
  type EligibleEvidence,
  type EligibleNote,
  type EligibleSegment,
  type WorkspaceAISettings,
  type WorkspacePlan,
} from '../types';

type Row = Record<string, unknown>;

/**
 * Reads for the AI hooks. Works with the browser, server or service-role
 * client; RLS applies to the first two.
 */

/**
 * The project's off-limits topics (from its brief). The AI never reads text that mentions
 * them: every loader below drops matching rows, and the task pipeline only accepts evidence
 * ids that come back from these loaders, so a prompt can't bring them back.
 */
export async function loadOffLimits(
  supabase: SupabaseClient,
  projectId: string,
): Promise<string[]> {
  const { data } = await supabase
    .from('project_briefs')
    .select('off_limits')
    .eq('project_id', projectId)
    .maybeSingle();
  return ((data as Row | null)?.['off_limits'] as string[] | null) ?? [];
}

/**
 * The brief as the AI may see it. Null when the project has none, it is empty, or the study
 * stands on its own goal and questions (brief_mode = 'own').
 */
export async function loadBriefForAi(
  supabase: SupabaseClient,
  projectId: string,
  studyId?: string | null,
): Promise<AiBrief | null> {
  const { data } = await supabase
    .from('project_briefs')
    .select('research_questions, decision, goal, hypotheses')
    .eq('project_id', projectId)
    .maybeSingle();
  if (!data) return null;
  if (studyId) {
    const { data: study } = await supabase
      .from('studies')
      .select('brief_mode')
      .eq('id', studyId)
      .maybeSingle();
    if ((study as Row | null)?.['brief_mode'] === 'own') return null;
  }
  const row = data as Row;
  const brief: AiBrief = {
    questions: (row['research_questions'] as string[] | null) ?? [],
    decision: (row['decision'] as string | null) ?? null,
    goal: (row['goal'] as string | null) ?? null,
    hypotheses: (row['hypotheses'] as { id: string; text: string }[] | null) ?? [],
  };
  const empty =
    brief.questions.length === 0 && !brief.decision && !brief.goal && brief.hypotheses.length === 0;
  return empty ? null : brief;
}

/** Evidence AI may use, through the ai_eligible_evidence() consent filter (migration 0012). */
export async function loadEligibleEvidence(
  supabase: SupabaseClient,
  projectId: string,
  studyId?: string | null,
): Promise<EligibleEvidence[]> {
  const { data, error } = await supabase.rpc('ai_eligible_evidence', {
    p_project_id: projectId,
    p_study_id: studyId ?? null,
  });
  if (error) throw new Error(`could not load eligible evidence: ${error.message}`);
  const mapped = ((data ?? []) as Row[]).map((r) => ({
    evidenceId: r['evidence_id'] as string,
    sourceId: r['source_id'] as string,
    studyId: r['study_id'] as string,
    participantId: (r['participant_id'] as string | null) ?? null,
    participantLabel: (r['participant_label'] as string | null) ?? null,
    evidenceType: r['evidence_type'] as string,
    content: r['content'] as string,
    startOffset: (r['start_offset'] as number | null) ?? null,
    endOffset: (r['end_offset'] as number | null) ?? null,
    speaker: (r['speaker'] as string | null) ?? null,
    validationStatus: (r['validation_status'] as string | undefined) ?? 'accepted',
  }));
  return withoutOffLimits(mapped, (e) => e.content, await loadOffLimits(supabase, projectId)).kept;
}

/**
 * Researcher notes AI may read, through ai_eligible_notes() (migration 0034): the same
 * consent and sensitivity rules as evidence, plus the study's notes switch. Context only.
 */
export async function loadEligibleNotes(
  supabase: SupabaseClient,
  projectId: string,
  studyId?: string | null,
): Promise<EligibleNote[]> {
  const { data, error } = await supabase.rpc('ai_eligible_notes', {
    p_project_id: projectId,
    p_study_id: studyId ?? null,
  });
  if (error) throw new Error(`could not load eligible notes: ${error.message}`);
  const mapped = ((data ?? []) as Row[]).map((r) => ({
    noteId: r['note_id'] as string,
    sourceId: r['source_id'] as string,
    studyId: r['study_id'] as string,
    participantLabel: (r['participant_label'] as string | null) ?? null,
    content: r['content'] as string,
    startMs: (r['start_ms'] as number | null) ?? null,
  }));
  return withoutOffLimits(mapped, (n) => n.content, await loadOffLimits(supabase, projectId)).kept;
}

/** A source's segments AI may read, through ai_eligible_segments() (migration 0013). */
export async function loadEligibleSegments(
  supabase: SupabaseClient,
  sourceId: string,
): Promise<EligibleSegment[]> {
  const all: EligibleSegment[] = [];
  const { data: src } = await supabase
    .from('research_sources')
    .select('project_id')
    .eq('id', sourceId)
    .maybeSingle();
  const offLimits = src ? await loadOffLimits(supabase, (src as Row)['project_id'] as string) : [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .rpc('ai_eligible_segments', { p_source_id: sourceId })
      .range(from, from + 999);
    if (error) throw new Error(`could not load eligible segments: ${error.message}`);
    const rows = (data ?? []) as Row[];
    all.push(
      ...rows.map((r) => ({
        segmentId: r['segment_id'] as string,
        ordinal: r['ordinal'] as number,
        kind: r['kind'] as string,
        startOffset: r['start_offset'] as number,
        endOffset: r['end_offset'] as number,
        startMs: (r['start_ms'] as number | null) ?? null,
        speaker: (r['speaker'] as string | null) ?? null,
        isResearcher: Boolean(r['is_researcher']),
        participantId: (r['participant_id'] as string | null) ?? null,
        participantLabel: (r['participant_label'] as string | null) ?? null,
        content: r['content'] as string,
      })),
    );
    if (rows.length < 1000) return withoutOffLimits(all, (x) => x.content, offLimits).kept;
  }
}

export function mapAISettings(
  workspaceId: string,
  row: Row | null,
  plan: WorkspacePlan = 'free',
): WorkspaceAISettings {
  if (!row) return { workspaceId, ...DEFAULT_AI_SETTINGS, plan };
  return {
    workspaceId,
    aiEnabled: Boolean(row['ai_enabled']),
    monthlyCapUsd: Number(row['monthly_cap_usd']),
    inferenceRegion: row['inference_region'] as WorkspaceAISettings['inferenceRegion'],
    enabledAt: (row['enabled_at'] as string | null) ?? null,
    plan,
    deepMode: row['deep_mode'] === 'auto' ? 'auto' : 'ask',
    deepRunsLimit: null,
    deepRunsUsed: 0,
    agent: mapAgentDefaults(row),
  };
}

function mapAgentDefaults(row: Row): AgentDefaults {
  const d = DEFAULT_AI_SETTINGS.agent;
  return {
    spendLimitUsd: Number(row['agent_spend_limit_usd'] ?? d.spendLimitUsd),
    chorusInsights: (row['agent_chorus_insights'] as boolean | undefined) ?? d.chorusInsights,
    chorusCheck: (row['agent_chorus_check'] as boolean | undefined) ?? d.chorusCheck,
  };
}

function monthStartUtc(): Date {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/**
 * Deep (Chorus) runs the plan includes this cycle and how many are used. Counted from the run
 * log: succeeded runs on a Claude model this cycle. Unavailable (null limit) when the plan has
 * none or the reads fail, which simply means everything runs on the everyday engine.
 */
export async function loadDeepAllowance(
  supabase: SupabaseClient,
  workspaceId: string,
): Promise<{ limit: number | null; used: number; plan?: 'free' | 'pro' | 'atlas' }> {
  try {
    const { data, error } = await supabase.rpc('workspace_billing_summary', {
      p_workspace_id: workspaceId,
    });
    const r = ((data ?? []) as Row[])[0];
    if (error || !r) return { limit: null, used: 0 };
    const plan = String(r['effective_plan']) as 'free' | 'pro' | 'atlas';
    const limit = deepRunsLimit(plan, Number(r['billable_seats']) || 1);
    if (limit === null) return { limit: null, used: 0, plan };
    const cycle = await supabase.rpc('workspace_usage_cycle', { p_workspace_id: workspaceId });
    const cycleStart = ((cycle.data ?? []) as Row[])[0]?.['cycle_start'];
    const start = cycleStart ? new Date(String(cycleStart)) : monthStartUtc();
    const { count } = await supabase
      .from('ai_runs')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .eq('status', 'succeeded')
      .like('model', '%claude-%')
      // Part of a run's self-check: a small call on a lighter model, not a deep run.
      .neq('task', checkClaimsV1.id)
      .gte('created_at', start.toISOString());
    return { limit, used: count ?? 0, plan };
  } catch {
    return { limit: null, used: 0 };
  }
}

/** The workspace's plan; free when no row exists. Members can read it but never change it. */
export async function loadPlan(
  supabase: SupabaseClient,
  workspaceId: string,
): Promise<WorkspacePlan> {
  // The effective plan: a lapsed trial, failed payment past its grace, or ended period is Free.
  const { data, error } = await supabase.rpc('workspace_effective_plan', {
    p_workspace_id: workspaceId,
  });
  if (error) throw new Error(`could not load the plan: ${error.message}`);
  return typeof data === 'string' && data !== 'free' ? 'paid' : 'free';
}

/** Engines the Resigna team switched off platform-wide. A read error means none are off. */
async function loadDisabledEngines(supabase: SupabaseClient): Promise<('motif' | 'chorus')[]> {
  try {
    const { data } = await supabase
      .from('platform_engine_switches')
      .select('engine')
      .eq('enabled', false);
    return ((data ?? []) as { engine: string }[])
      .map((r) => r.engine)
      .filter((e): e is 'motif' | 'chorus' => e === 'motif' || e === 'chorus');
  } catch {
    return [];
  }
}

export async function loadAISettings(
  supabase: SupabaseClient,
  workspaceId: string,
): Promise<WorkspaceAISettings> {
  const [{ data, error }, plan, deep, disabledEngines] = await Promise.all([
    supabase
      .from('workspace_ai_settings')
      .select('*')
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
    loadPlan(supabase, workspaceId),
    loadDeepAllowance(supabase, workspaceId),
    loadDisabledEngines(supabase),
  ]);
  if (error) throw new Error(`could not load AI settings: ${error.message}`);
  return {
    ...mapAISettings(workspaceId, data as Row | null, plan),
    deepRunsLimit: deep.limit,
    deepRunsUsed: deep.used,
    ...(deep.plan ? { planName: deep.plan } : {}),
    disabledEngines,
  };
}

export async function saveAISettings(
  supabase: SupabaseClient,
  settings: Pick<WorkspaceAISettings, 'workspaceId' | 'aiEnabled' | 'monthlyCapUsd' | 'deepMode'>,
  userId: string,
): Promise<WorkspaceAISettings> {
  const { data, error } = await supabase
    .from('workspace_ai_settings')
    .upsert({
      workspace_id: settings.workspaceId,
      ai_enabled: settings.aiEnabled,
      monthly_cap_usd: settings.monthlyCapUsd,
      enabled_at: settings.aiEnabled ? new Date().toISOString() : null,
      deep_mode: settings.deepMode,
      updated_by: userId,
    })
    .select('*')
    .single();
  if (error) throw new Error(`could not save AI settings: ${error.message}`);
  return mapAISettings(
    settings.workspaceId,
    data as Row,
    await loadPlan(supabase, settings.workspaceId),
  );
}

/** Saves what R-Agent runs start with. Owners and admins only (row-level security). */
export async function saveAgentDefaults(
  supabase: SupabaseClient,
  settings: Pick<WorkspaceAISettings, 'workspaceId' | 'aiEnabled' | 'monthlyCapUsd' | 'agent'>,
  userId: string,
): Promise<void> {
  const { agent, workspaceId, aiEnabled } = settings;
  const fields = {
    agent_spend_limit_usd: agent.spendLimitUsd,
    agent_chorus_insights: agent.chorusInsights,
    agent_chorus_check: agent.chorusCheck,
    updated_by: userId,
  };
  const table = () => supabase.from('workspace_ai_settings');
  const saved = await table().update(fields).eq('workspace_id', workspaceId).select('workspace_id');
  if (saved.error) throw new Error(saved.error.message);
  if (saved.data.length) return;
  // No row yet: the workspace never saved its AI settings, so what applies now is written with it.
  const { error } = await table().insert({
    workspace_id: workspaceId,
    ...fields,
    monthly_cap_usd: settings.monthlyCapUsd,
    ai_enabled: aiEnabled,
    ...(aiEnabled ? { enabled_at: new Date().toISOString() } : {}),
  });
  if (error) throw new Error(error.message);
}

export async function spendThisMonth(
  supabase: SupabaseClient,
  workspaceId: string,
): Promise<number> {
  const { data, error } = await supabase.rpc('workspace_ai_spend_this_month', {
    p_workspace_id: workspaceId,
  });
  if (error) throw new Error(`could not load AI spend: ${error.message}`);
  return Number(data ?? 0);
}

/** A study's goal and questions plus the project brief's, without repeats. The brief is context only. */
export function withBriefContext(
  studyGoal: string | null,
  questions: string[],
  brief: AiBrief | null,
): { studyGoal: string | null; researchQuestions: string[] } {
  if (!brief) return { studyGoal, researchQuestions: questions };
  const seen = new Set<string>();
  const researchQuestions = [...questions, ...brief.questions].filter((q) => {
    const k = q.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { studyGoal: studyGoal ?? brief.goal ?? brief.decision, researchQuestions };
}
