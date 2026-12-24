import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  canFinishOnRules,
  currentStep,
  isReview,
  moreToSpend,
  optionsFor,
  planSteps,
} from '../domain/run.domain';
import type { ReviewDecision, RunAction, RunOptions, StepKind } from '../types/run.types';
import { logEvent, must, rows, RunError } from './db.server';
import { rewriteIntro } from './findings.server';
import type { IntroAi } from '@/modules/findings';
import { planRun } from './plan.server';
import { loadReview, submitReview } from './review.server';
import { loadRun, loadSteps, type LoadedRun } from './run.server';
import { runnerName, wakeRunner } from './runner.server';

/** What a person can do with a run. Every call uses their own signed-in client. */

export async function startRun(
  supabase: SupabaseClient,
  userId: string,
  input: { projectId: string; studyId: string } & Pick<RunOptions, 'chorus' | 'tickets'>,
): Promise<string> {
  // Worked out again here, so an old plan page can't start something that is no longer allowed.
  const plan = await planRun(supabase, input.projectId, input.studyId);
  if (plan.openRunId) return plan.openRunId;
  if (plan.blocked) throw new RunError(plan.blocked, 409);

  const runner = runnerName();
  const options = optionsFor(plan.facts, { ...plan.defaults, ...input });
  const { data, error } = await supabase
    .from('agent_runs')
    .insert({
      project_id: input.projectId,
      study_id: input.studyId,
      goal: 'prepare_findings',
      // Paused until its steps are written, so no worker can pick up half a plan.
      status: 'paused',
      pause_reason: 'person',
      runner,
      spend_limit_usd: plan.spendLimitUsd,
      options,
      started_by: userId,
    })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') throw new RunError('A run is already open on this study.', 409);
    throw new Error(`start the run: ${error.message}`);
  }
  const id = data.id as string;
  try {
    await must(
      supabase.from('agent_run_steps').insert(
        planSteps(plan.facts, options).map((s, i) => ({
          run_id: id,
          project_id: input.projectId,
          position: i + 1,
          kind: s.kind,
          engine: s.engine,
        })),
      ),
      'write the plan',
    );
    await logEvent(supabase, { id, projectId: input.projectId }, 'Started', null, userId);
    await setStatus(supabase, id, ['paused'], { status: 'working', pause_reason: null });
    await wakeRunner({ id, runner });
  } catch (e) {
    await supabase
      .from('agent_runs')
      .update({ status: 'stopped', pause_reason: null, finished_at: new Date().toISOString() })
      .eq('id', id);
    throw e;
  }
  return id;
}

/** A run its caller may change, or a plain refusal. */
export async function openRun(supabase: SupabaseClient, runId: string): Promise<LoadedRun> {
  const run = await loadRun(supabase, runId);
  if (!run) throw new RunError('Run not found.', 404);
  const { data } = await supabase.rpc('is_project_editor', { p_project_id: run.projectId });
  if (data !== true) throw new RunError('Only editors of this project can change a run.', 403);
  return run;
}

async function setStatus(
  supabase: SupabaseClient,
  runId: string,
  from: string[],
  fields: Record<string, unknown>,
): Promise<void> {
  const { data, error } = await supabase
    .from('agent_runs')
    .update(fields)
    .eq('id', runId)
    .in('status', from)
    .select('id, runner');
  if (error?.code === '23505') {
    throw new RunError('Another run is already open on this study.', 409);
  }
  if (error) throw new Error(`change the run: ${error.message}`);
  if (!data?.length) throw new RunError('The run has moved on. Reload the page.', 409);
}

async function wake(supabase: SupabaseClient, runId: string): Promise<void> {
  const [r] = await rows(
    supabase.from('agent_runs').select('id, runner').eq('id', runId),
    'load the runner',
  );
  if (r) await wakeRunner({ id: runId, runner: r['runner'] as 'inngest' | 'inline' });
}

export async function changeRun(
  supabase: SupabaseClient,
  userId: string,
  runId: string,
  action: RunAction,
): Promise<void> {
  const run = await openRun(supabase, runId);
  const log = (title: string, detail?: string) => logEvent(supabase, run, title, detail, userId);
  if (action === 'pause') {
    await setStatus(supabase, runId, ['working'], { status: 'paused', pause_reason: 'person' });
    await log('Paused');
    return;
  }
  if (action === 'stop') {
    await setStatus(supabase, runId, ['working', 'waiting', 'paused', 'failed'], {
      status: 'stopped',
      pause_reason: null,
      error_message: null,
      finished_at: new Date().toISOString(),
    });
    await log('Stopped', 'What it suggested so far stays in Suggestions.');
    return;
  }
  if (action === 'resume' || action === 'finish') {
    const [r] = await rows(
      supabase.from('agent_runs').select('pause_reason').eq('id', runId),
      'load the run',
    );
    const atLimit = r?.['pause_reason'] === 'limit';
    const step = currentStep(await loadSteps(supabase, runId))?.kind;
    if (action === 'finish') {
      if (!atLimit || !canFinishOnRules(step)) {
        throw new RunError('This run still needs its engine. Allow more, or stop it.', 409);
      }
      await setStatus(supabase, runId, ['paused'], {
        status: 'working',
        pause_reason: null,
        options: { ...run.options, frugal: true },
      });
      await log('Finishing with rules', 'No engine is used from here on.');
      await wake(supabase, runId);
      return;
    }
    const limit = run.spendLimitUsd + moreToSpend(step);
    await setStatus(supabase, runId, ['paused'], {
      status: 'working',
      pause_reason: null,
      ...(atLimit ? { spend_limit_usd: limit } : {}),
    });
    await log(atLimit ? `Raised the limit to $${limit.toFixed(2)}` : 'Continued');
  } else {
    await setStatus(supabase, runId, ['failed'], {
      status: 'working',
      error_message: null,
      finished_at: null,
    });
    await log('Tried again');
  }
  await wake(supabase, runId);
}

export async function reviewFor(supabase: SupabaseClient, runId: string, kind: StepKind) {
  const run = await loadRun(supabase, runId);
  if (!run) throw new RunError('Run not found.', 404);
  if (!isReview(kind)) throw new RunError('That step has no review.', 400);
  return loadReview(supabase, run, kind);
}

export async function decide(
  supabase: SupabaseClient,
  userId: string,
  runId: string,
  decision: ReviewDecision,
): Promise<void> {
  const run = await openRun(supabase, runId);
  await submitReview(supabase, userId, run, decision);
  await wake(supabase, runId);
}

/** A new introduction for the page of a run, asked for by the person editing it. */
export async function introForPage(
  supabase: SupabaseClient,
  userId: string,
  pageId: string,
  insightIds: string[],
): Promise<IntroAi> {
  const [found] = await rows(
    supabase
      .from('agent_runs')
      .select('id')
      .eq('findings_page_id', pageId)
      .order('created_at', { ascending: false })
      .limit(1),
    'find the run of the page',
  );
  if (!found) throw new RunError('Only a page that R-Agent drafted has a written introduction.');
  const run = await openRun(supabase, found['id'] as string);
  const written = await rewriteIntro(supabase, userId, run, insightIds);
  if ('problem' in written) {
    throw new RunError(`No new introduction this time, because ${written.problem}.`, 409);
  }
  return written;
}
