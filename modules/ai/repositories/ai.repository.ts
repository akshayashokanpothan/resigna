import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_AI_SETTINGS, type EligibleEvidence, type WorkspaceAISettings } from '../types';

type Row = Record<string, unknown>;

/**
 * Reads for the AI hooks. Works with the browser, server or service-role
 * client; RLS applies to the first two.
 */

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
  return ((data ?? []) as Row[]).map((r) => ({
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
  }));
}

export function mapAISettings(workspaceId: string, row: Row | null): WorkspaceAISettings {
  if (!row) return { workspaceId, ...DEFAULT_AI_SETTINGS };
  return {
    workspaceId,
    aiEnabled: Boolean(row['ai_enabled']),
    monthlyCapUsd: Number(row['monthly_cap_usd']),
    inferenceRegion: row['inference_region'] as WorkspaceAISettings['inferenceRegion'],
    enabledAt: (row['enabled_at'] as string | null) ?? null,
  };
}

export async function loadAISettings(
  supabase: SupabaseClient,
  workspaceId: string,
): Promise<WorkspaceAISettings> {
  const { data, error } = await supabase
    .from('workspace_ai_settings')
    .select('*')
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (error) throw new Error(`could not load AI settings: ${error.message}`);
  return mapAISettings(workspaceId, data as Row | null);
}

export async function saveAISettings(
  supabase: SupabaseClient,
  settings: Pick<WorkspaceAISettings, 'workspaceId' | 'aiEnabled' | 'monthlyCapUsd'>,
  userId: string,
): Promise<WorkspaceAISettings> {
  const { data, error } = await supabase
    .from('workspace_ai_settings')
    .upsert({
      workspace_id: settings.workspaceId,
      ai_enabled: settings.aiEnabled,
      monthly_cap_usd: settings.monthlyCapUsd,
      enabled_at: settings.aiEnabled ? new Date().toISOString() : null,
      updated_by: userId,
    })
    .select('*')
    .single();
  if (error) throw new Error(`could not save AI settings: ${error.message}`);
  return mapAISettings(settings.workspaceId, data as Row);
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
