import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { linearConnection } from '@/modules/actions/server/linear.server';
import { deepRunsLeft } from '@/modules/ai/deep';
import { getAIProvider, hasChorus } from '@/modules/ai/providers';
import { loadAISettings, spendThisMonth } from '@/modules/ai/repositories/ai.repository';
import { OPEN_STATUSES } from '../domain/run.domain';
import type { RunPlan } from '../types/run.types';
import { agentReady, rows, RunError, type Row } from './db.server';
import { runsInBackground } from './runner.server';
import { studySources } from './sources.server';

/** What "Prepare findings" would do for a study. Reads only; nothing runs and nothing is sent. */
export async function planRun(
  supabase: SupabaseClient,
  projectId: string,
  studyId: string,
): Promise<RunPlan> {
  const [project] = await rows(
    supabase.from('projects').select('id, workspace_id, status').eq('id', projectId),
    'load the project',
  );
  if (!project) throw new RunError('Project not found.', 404);
  const workspaceId = project['workspace_id'] as string;

  const [settings, sources, openRuns, canEdit, loose, themes, accepted, spentUsd, linear] =
    await Promise.all([
      loadAISettings(supabase, workspaceId),
      studySources(supabase, projectId, studyId),
      rows(
        supabase
          .from('agent_runs')
          .select('id, study_id, projects!inner(workspace_id)')
          .eq('projects.workspace_id', workspaceId)
          .in('status', OPEN_STATUSES),
        'look for open runs',
      ),
      supabase.rpc('is_project_editor', { p_project_id: projectId }),
      // Observations a run could group, themes it could draft from, insights it could write up.
      head(supabase, 'observations', projectId),
      head(supabase, 'themes', projectId),
      head(supabase, 'insights', projectId),
      spendThisMonth(supabase, workspaceId),
      hasLinear(supabase),
    ]);
  const provider = getAIProvider(settings);
  const chorus = hasChorus(settings);
  const deepLeft = chorus ? deepRunsLeft(settings.deepRunsLimit, settings.deepRunsUsed) : null;
  const toRead = sources.readable.filter((s) => s.work !== 'none').length;
  const openRunId =
    (openRuns.find((r) => r['study_id'] === studyId)?.['id'] as string | undefined) ?? null;

  return {
    projectId,
    studyId,
    studyTitle: sources.studyTitle,
    facts: {
      engine: provider.name,
      free: !!provider.free,
      readable: sources.readable.length,
      total: sources.total,
      toRead,
      deepLeft,
      claims: chorus && settings.planName === 'atlas' && settings.agent.chorusCheck,
      linear,
    },
    defaults: { chorus: settings.agent.chorusInsights && !!deepLeft, tickets: linear },
    month: {
      spentUsd,
      capUsd: settings.monthlyCapUsd,
      deepUsed: settings.deepRunsUsed,
      deepLimit: chorus ? settings.deepRunsLimit : null,
    },
    leftOut: sources.leftOut,
    spendLimitUsd: settings.agent.spendLimitUsd,
    background: runsInBackground(),
    openRunId,
    blocked: blockedBecause({
      project,
      canEdit: canEdit.data === true,
      aiEnabled: settings.aiEnabled,
      free: settings.plan === 'free',
      otherOpen: openRuns.length > 0 && !openRunId,
      sources: { total: sources.total, readable: sources.readable.length },
      nothingToDo: toRead === 0 && loose + themes + accepted === 0,
    }),
  };
}

function blockedBecause(f: {
  project: Row;
  canEdit: boolean;
  aiEnabled: boolean;
  free: boolean;
  otherOpen: boolean;
  sources: { total: number; readable: number };
  nothingToDo: boolean;
}): string | null {
  if (!agentReady()) return 'R-Agent runs are not switched on here yet.';
  if (!f.canEdit) return 'You can view this project, but only editors can start a run.';
  if (f.project['status'] === 'archived') return 'This project is archived. Restore it first.';
  if (!f.aiEnabled) return 'AI is turned off for this workspace. Turn it on in Settings, AI.';
  if (f.sources.total === 0) return 'Add an interview to this study first.';
  if (f.sources.readable === 0) return 'R-Agent may not read any interview in this study yet.';
  if (f.free && f.otherOpen) {
    return 'The Free plan runs one goal at a time. Finish or stop the open run first.';
  }
  if (f.nothingToDo) return 'There is nothing new here to work on.';
  return null;
}

async function head(supabase: SupabaseClient, table: string, projectId: string): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .neq('validation_status', 'rejected');
  if (error) throw new Error(`count ${table}: ${error.message}`);
  return count ?? 0;
}

/** Whether the signed-in person has a working Linear connection. */
const hasLinear = (supabase: SupabaseClient): Promise<boolean> =>
  linearConnection(supabase).then(
    () => true,
    () => false,
  );
