import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isChorusModel } from '@/modules/ai/deep';
import { AIRunError } from '@/modules/ai/server/pipeline';
import { runWithEngineContext } from '@/modules/ai/server/engine-choice';
import { runInsightDrafts } from '@/modules/ai/server/insights.server';
import { runSuggestions } from '@/modules/ai/server/suggestions.server';
import { runThemeSuggestions } from '@/modules/ai/server/themes.server';
import { logger } from '@/shared/logger';
import { currentStep, isReview, plural, usesEngine } from '../domain/run.domain';
import type {
  ReviewData,
  ReviewKind,
  RunClaim,
  RunOptions,
  RunSummary,
  SelfCheck,
  StepKind,
  StepStatus,
} from '../types/run.types';
import { agentClient, logEvent, must, rows } from './db.server';
import { checkClaims, checkFindings, draftFindings } from './findings.server';
import { loadReview } from './review.server';
import { studySources } from './sources.server';

/**
 * Works on a run, one small piece at a time: check access, read one interview, group, draft, check.
 * Each piece loads the run again, so a pause, a stop, a withdrawn consent or a lost permission
 * takes effect before the next one. Nothing here can accept research: it only makes suggestions,
 * and the token it works with could not do more (migration 0059).
 */

export type AdvanceState =
  /** There is more to do now. */
  | 'continue'
  /** Another worker has it. */
  | 'busy'
  /** It needs a person, or it ended. */
  | 'waiting'
  | 'ended';

interface QueueItem {
  sourceId: string;
  title: string;
  stage: 'evidence' | 'observations';
  quotes?: number;
}

export interface LoadedRun {
  id: string;
  projectId: string;
  studyId: string;
  status: string;
  startedBy: string | null;
  spendLimitUsd: number;
  findingsPageId: string | null;
  options: RunOptions;
  claims: RunClaim[];
  summary: RunSummary;
}

interface LoadedStep {
  position: number;
  kind: StepKind;
  status: StepStatus;
  work: { queue?: QueueItem[]; attempts?: number };
}

/** How often a step is tried before the run stops and asks. */
const MAX_ATTEMPTS = 2;

export async function loadStarter(client: SupabaseClient, runId: string): Promise<string | null> {
  const [run] = await rows(
    client.from('agent_runs').select('started_by').eq('id', runId),
    'load who started the run',
  );
  return (run?.['started_by'] as string | null | undefined) ?? null;
}

export async function loadRun(supabase: SupabaseClient, runId: string): Promise<LoadedRun | null> {
  const [r] = await rows(
    supabase
      .from('agent_runs')
      .select(
        'id, project_id, study_id, status, started_by, spend_limit_usd, findings_page_id, options, claims, summary',
      )
      .eq('id', runId),
    'load the run',
  );
  if (!r) return null;
  return {
    id: r['id'] as string,
    projectId: r['project_id'] as string,
    studyId: r['study_id'] as string,
    status: r['status'] as string,
    startedBy: (r['started_by'] as string | null) ?? null,
    spendLimitUsd: Number(r['spend_limit_usd']),
    findingsPageId: (r['findings_page_id'] as string | null) ?? null,
    options: (r['options'] as RunOptions | null) ?? {},
    claims: (r['claims'] as RunClaim[] | null) ?? [],
    summary: (r['summary'] as RunSummary | null) ?? {},
  };
}

export async function loadSteps(supabase: SupabaseClient, runId: string): Promise<LoadedStep[]> {
  const list = await rows(
    supabase
      .from('agent_run_steps')
      .select('position, kind, status, work')
      .eq('run_id', runId)
      .order('position'),
    'load the steps',
  );
  return list as unknown as LoadedStep[];
}

export async function runSpend(supabase: SupabaseClient, runId: string): Promise<number> {
  const list = await rows(
    supabase.from('ai_runs').select('cost_usd').eq('agent_run_id', runId),
    'load the run’s spend',
  );
  return list.reduce((sum, r) => sum + Number(r['cost_usd'] ?? 0), 0);
}

export async function setStep(
  supabase: SupabaseClient,
  runId: string,
  kind: StepKind,
  fields: {
    status?: StepStatus;
    detail?: string | null;
    engine?: string;
    work?: LoadedStep['work'];
  },
): Promise<void> {
  const now = new Date().toISOString();
  await must(
    supabase
      .from('agent_run_steps')
      .update({
        ...fields,
        ...(fields.detail ? { detail: fields.detail.slice(0, 500) } : {}),
        ...(fields.status === 'running' ? { started_at: now } : {}),
        ...(fields.status === 'done' || fields.status === 'skipped' ? { finished_at: now } : {}),
      })
      .eq('run_id', runId)
      .eq('kind', kind),
    'save the step',
  );
}

/** Moves a working run on. A run someone just paused or stopped keeps that. */
async function setRun(
  supabase: SupabaseClient,
  runId: string,
  fields: Record<string, unknown>,
): Promise<void> {
  await must(
    supabase.from('agent_runs').update(fields).eq('id', runId).eq('status', 'working'),
    'save the run',
  );
}

async function addToSummary(supabase: SupabaseClient, run: LoadedRun, more: RunSummary) {
  run.summary = { ...run.summary, ...more };
  await must(
    supabase.from('agent_runs').update({ summary: run.summary }).eq('id', run.id),
    'save the run’s numbers',
  );
}

/** Marks a run as failed; the page offers to try again from the same step. */
export async function failRun(
  supabase: SupabaseClient,
  runId: string,
  message = 'Something went wrong on our side. Nothing was lost: try again.',
): Promise<void> {
  await setRun(supabase, runId, {
    status: 'failed',
    error_message: message,
    lease_until: null,
    finished_at: new Date().toISOString(),
  });
}

export async function advanceRun(args: {
  runId: string;
  /** Who started the run: the work goes through this person's access. */
  starter: string;
  /** Only used to record that the starter lost access, which their own token can't. */
  record: SupabaseClient;
}): Promise<AdvanceState> {
  const { runId, starter } = args;
  const supabase = agentClient(starter);

  const run = await loadRun(supabase, runId);
  const editor = run
    ? await supabase.rpc('is_project_editor', { p_project_id: run.projectId })
    : null;
  if (editor?.error) throw new Error(`check access: ${editor.error.message}`);
  if (!run || !editor?.data) {
    await setRun(args.record, runId, {
      status: 'stopped',
      lease_until: null,
      finished_at: new Date().toISOString(),
      error_message: 'The person who started this run can no longer edit the project.',
    });
    return 'ended';
  }
  if (run.status === 'waiting' || run.status === 'paused') return 'waiting';
  if (run.status !== 'working') return 'ended';

  const { data: claimed, error } = await supabase.rpc('agent_run_claim', { p_run_id: runId });
  if (error) throw new Error(`claim the run: ${error.message}`);
  if (!claimed) return 'busy';
  try {
    return await workOnce(supabase, run, starter);
  } finally {
    await supabase.from('agent_runs').update({ lease_until: null }).eq('id', runId);
  }
}

async function workOnce(
  supabase: SupabaseClient,
  run: LoadedRun,
  userId: string,
): Promise<AdvanceState> {
  const steps = await loadSteps(supabase, run.id);
  const step = currentStep(steps);
  if (!step) {
    await setRun(supabase, run.id, {
      status: 'finished',
      finished_at: new Date().toISOString(),
    });
    await logEvent(supabase, run, 'Finished');
    return 'ended';
  }

  if (isReview(step.kind)) return openReview(supabase, run, step.kind);

  if (usesEngine(step.kind, run.options) && run.spendLimitUsd > 0) {
    const spent = await runSpend(supabase, run.id);
    if (spent >= run.spendLimitUsd) {
      await setRun(supabase, run.id, { status: 'paused', pause_reason: 'limit' });
      await logEvent(
        supabase,
        run,
        'Reached its spending limit',
        `It has spent $${spent.toFixed(2)} of $${run.spendLimitUsd.toFixed(2)}, so it stopped to ask.`,
      );
      return 'waiting';
    }
  }

  if (step.status !== 'running') await setStep(supabase, run.id, step.kind, { status: 'running' });
  try {
    // Chorus drafts insights when the plan says so. If it gives no usable answer, the everyday
    // engine takes the second try, so one run never uses two deep runs.
    const choice =
      step.kind === 'insights' && run.options.chorus && !step.work.attempts ? 'chorus' : 'standard';
    await runWithEngineContext({ choice, agentRunId: run.id }, () =>
      DO[step.kind as keyof typeof DO](supabase, run, step, userId),
    );
    return 'continue';
  } catch (e) {
    return onError(supabase, run, step, e);
  }
}

async function openReview(
  supabase: SupabaseClient,
  run: LoadedRun,
  kind: ReviewKind,
): Promise<AdvanceState> {
  const review = await loadReview(supabase, run, kind);
  const count = reviewSize(review);
  if (count === 0) {
    const detail = kind === 'review_tickets' ? 'Nothing to send' : 'Nothing new to review';
    await setStep(supabase, run.id, kind, { status: 'skipped', detail });
    return 'continue';
  }
  await setStep(supabase, run.id, kind, { status: 'waiting', detail: 'Waiting for you' });
  await setRun(supabase, run.id, { status: 'waiting' });
  await logEvent(
    supabase,
    run,
    kind === 'review_tickets' ? 'Prepared Linear tickets' : 'Stopped for your review',
    {
      review_evidence: `${plural(count, 'observation')} to look at, with the quotes behind them.`,
      review_insights: `${plural(count, 'insight')} to look at.`,
      review_tickets: `${plural(count, 'insight')} could become a ticket. Nothing is sent until you press Create.`,
    }[kind],
  );
  return 'waiting';
}

function reviewSize(review: ReviewData): number {
  if (review.kind === 'review_insights') return review.insights.length;
  if (review.kind === 'review_tickets') return review.tickets.length;
  return review.groups.reduce((n, g) => n + g.observations.length, 0);
}

type Work = (
  supabase: SupabaseClient,
  run: LoadedRun,
  step: LoadedStep,
  userId: string,
) => Promise<void>;

const DO: Record<Exclude<StepKind, ReviewKind>, Work> = {
  async access(supabase, run) {
    const sources = await studySources(supabase, run.projectId, run.studyId);
    const queue: QueueItem[] = sources.readable
      .filter((s) => s.work !== 'none')
      .map((s) => ({
        sourceId: s.id,
        title: s.title,
        stage: s.work === 'read' ? 'evidence' : 'observations',
      }));
    const detail = `${sources.readable.length} of ${plural(sources.total, 'interview')} can be read`;
    await setStep(supabase, run.id, 'read', { work: { queue } });
    await addToSummary(supabase, run, { leftOut: sources.leftOut });
    await logEvent(
      supabase,
      run,
      'Checked consent',
      [
        `${detail}.`,
        ...sources.leftOut.slice(0, 5).map((l) => `Left out ${l.title}: ${l.reason}.`),
        sources.leftOut.length > 5 ? `And ${sources.leftOut.length - 5} more.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    await setStep(supabase, run.id, 'access', { status: 'done', detail });
  },

  async read(supabase, run, step, userId) {
    const queue = step.work.queue ?? [];
    const item = queue[0];
    if (!item) {
      const { quotes = 0, observations = 0 } = run.summary;
      await setStep(supabase, run.id, 'read', {
        status: 'done',
        detail:
          quotes || observations
            ? `${plural(quotes, 'quote')}, ${plural(observations, 'observation')}`
            : 'Nothing new to read',
      });
      return;
    }
    const rest = queue.slice(1);

    // The queue holds ids only, so check each one is still an interview of this study.
    const [source] = await rows(
      supabase
        .from('research_sources')
        .select('id')
        .eq('id', item.sourceId)
        .eq('project_id', run.projectId)
        .eq('study_id', run.studyId),
      'load the interview',
    );
    if (!source) {
      await setStep(supabase, run.id, 'read', { work: { queue: rest } });
      return;
    }

    const result = await runSuggestions(supabase, {
      sourceId: item.sourceId,
      userId,
      kind: item.stage,
      includeUnreviewed: true,
    });
    if (item.stage === 'evidence') {
      const quotes = result.created.evidence;
      await addToSummary(supabase, run, { quotes: (run.summary.quotes ?? 0) + quotes });
      if (quotes === 0) await logRead(supabase, run, item, 0, 0, result.created.personalData);
      const next: QueueItem = { ...item, stage: 'observations', quotes };
      await setStep(supabase, run.id, 'read', {
        detail: readingDetail(run.summary),
        work: { queue: quotes ? [next, ...rest] : rest },
      });
      return;
    }
    const observations = result.created.observations;
    await addToSummary(supabase, run, {
      observations: (run.summary.observations ?? 0) + observations,
    });
    await logRead(supabase, run, item, item.quotes ?? 0, observations, 0);
    await setStep(supabase, run.id, 'read', {
      detail: readingDetail(run.summary),
      work: { queue: rest },
    });
  },

  async themes(supabase, run, _step, userId) {
    const result = await ignoringNothingToDo(() =>
      runThemeSuggestions(supabase, {
        projectId: run.projectId,
        userId,
        unreviewedOfStudy: run.studyId,
      }),
    );
    const detail =
      result && (result.created || result.added)
        ? [
            result.created ? plural(result.created, 'new theme') : null,
            result.added ? `${result.added} joined your themes` : null,
          ]
            .filter(Boolean)
            .join(', ')
        : 'No new groups';
    if (result) await addToSummary(supabase, run, { themes: result.created });
    await logEvent(
      supabase,
      run,
      'Grouped observations',
      result
        ? `${detail}.`
        : 'There were too few new observations to group. They still wait for your review.',
    );
    await setStep(supabase, run.id, 'themes', { status: 'done', detail });
  },

  async insights(supabase, run, _step, userId) {
    const result = await ignoringNothingToDo(() =>
      runInsightDrafts(supabase, { projectId: run.projectId, userId }),
    );
    const n = result?.created ?? 0;
    await addToSummary(supabase, run, { insights: n });
    const detail = n ? plural(n, 'draft') : 'Nothing new to draft';
    const engine = result ? await insightEngine(supabase, run) : null;
    await logEvent(
      supabase,
      run,
      n ? `Drafted insights${engine === 'Chorus' ? ' with Chorus' : ''}` : 'No new insights',
      n
        ? `${detail}, with the quotes behind ${n === 1 ? 'it' : 'them'} and any that push back.${engine === 'Chorus' ? ' Used 1 deep run.' : ''}`
        : 'Every theme you accepted already has an insight, or none is accepted yet.',
    );
    await setStep(supabase, run.id, 'insights', {
      status: 'done',
      detail,
      ...(engine ? { engine } : {}),
    });
  },

  async findings(supabase, run, _step, userId) {
    const page = await draftFindings(supabase, run, userId);
    if (!page) {
      const detail = 'No accepted insight to write up';
      await setStep(supabase, run.id, 'findings', { status: 'skipped', detail });
      await setStep(supabase, run.id, 'check', { status: 'skipped', detail: 'No page to check' });
      await logEvent(supabase, run, 'Made no findings page', `${detail} from this study.`);
      return;
    }
    await addToSummary(supabase, run, { page: page.numbers });
    await logEvent(
      supabase,
      run,
      'Drafted the findings page',
      `${plural(page.numbers.insights, 'insight')} you accepted. ${page.introNote ?? ''} It is a draft: only you can publish it.`.replace(
        / {2,}/g,
        ' ',
      ),
    );
    await setStep(supabase, run.id, 'findings', {
      status: 'done',
      detail: 'Saved as a draft',
      engine: page.introBy ?? 'Rules',
    });
  },

  async check(supabase, run, _step, userId) {
    const checks: SelfCheck[] = [];
    if (run.options.claims && !run.options.frugal) {
      const { claims, check } = await checkClaims(supabase, run, userId);
      await must(
        supabase.from('agent_runs').update({ claims }).eq('id', run.id),
        'save what the check found',
      );
      checks.push(check);
    }
    checks.push(...(await checkFindings(supabase, run)));
    await addToSummary(supabase, run, { checks });
    const fixed = checks.filter((c) => c.result === 'fixed').length;
    const attention = checks.filter((c) => c.result === 'attention').length;
    const detail =
      [
        fixed ? `${plural(fixed, 'problem')} found and fixed` : null,
        attention ? `${plural(attention, 'thing')} to look at` : null,
      ]
        .filter(Boolean)
        .join(', ') || 'No problems found';
    await logEvent(supabase, run, 'Checked its own work', `${detail}.`);
    await setStep(supabase, run.id, 'check', {
      status: 'done',
      detail,
      engine: checks.some((c) => c.id === 'claims' && c.result !== 'skipped')
        ? 'Chorus and rules'
        : 'Rules',
    });
  },
};

/** The engine that really drafted the insights: Chorus steps back when no deep run is left. */
async function insightEngine(supabase: SupabaseClient, run: LoadedRun): Promise<string | null> {
  if (!run.options.chorus) return null;
  const [last] = await rows(
    supabase
      .from('ai_runs')
      .select('model')
      .eq('agent_run_id', run.id)
      .eq('task', 'draft-insights')
      .eq('status', 'succeeded')
      .order('created_at', { ascending: false })
      .limit(1),
    'load the engine used',
  );
  if (!last) return null;
  if (isChorusModel(last['model'] as string)) return 'Chorus';
  const [read] = await rows(
    supabase.from('agent_run_steps').select('engine').eq('run_id', run.id).eq('kind', 'read'),
    'load the everyday engine',
  );
  return (read?.['engine'] as string | undefined) ?? null;
}

const readingDetail = (s: RunSummary) =>
  `${plural(s.quotes ?? 0, 'quote')}, ${plural(s.observations ?? 0, 'observation')} so far`;

async function logRead(
  supabase: SupabaseClient,
  run: LoadedRun,
  item: QueueItem,
  quotes: number,
  observations: number,
  personal: number,
) {
  const found = [
    item.quotes !== undefined || item.stage === 'evidence' ? plural(quotes, 'quote') : null,
    plural(observations, 'observation'),
  ].filter(Boolean);
  await logEvent(
    supabase,
    run,
    `Read ${item.title}`.slice(0, 200),
    quotes || observations
      ? `${found.join(' and ')} suggested.`
      : `Nothing to quote.${personal ? ` ${plural(personal, 'personal detail')} flagged.` : ''}`,
  );
}

/** "There is nothing to group or draft" is an answer, not a failure. */
async function ignoringNothingToDo<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof AIRunError && e.code === 'invalid_input') return null;
    throw e;
  }
}

async function onError(
  supabase: SupabaseClient,
  run: LoadedRun,
  step: LoadedStep,
  e: unknown,
): Promise<AdvanceState> {
  if (!(e instanceof AIRunError)) throw e;

  // The workspace has to change something first.
  if (e.code === 'ai_disabled' || e.code === 'cap_reached' || e.code === 'plan_required') {
    await setStep(supabase, run.id, step.kind, { status: 'failed', detail: e.message });
    await failRun(supabase, run.id, e.message);
    await logEvent(supabase, run, 'Stopped', e.message);
    return 'ended';
  }

  const queue = step.work.queue ?? [];
  // An interview it may no longer read (consent changed) or that has nothing to read: leave it out.
  const skipNow = e.code === 'ineligible_evidence' || e.code === 'invalid_input';
  const attempts = (step.work.attempts ?? 0) + 1;
  if (step.kind === 'read' && queue[0] && (skipNow || attempts >= MAX_ATTEMPTS)) {
    const reason = skipNow
      ? 'consent, the sensitive setting or its text does not allow it'
      : 'the engine gave no usable answer';
    const leftOut = [...(run.summary.leftOut ?? []), { title: queue[0].title, reason }];
    await addToSummary(supabase, run, { leftOut });
    await logEvent(supabase, run, `Left out ${queue[0].title}`.slice(0, 200), `Because ${reason}.`);
    await setStep(supabase, run.id, 'read', { work: { queue: queue.slice(1) } });
    return 'continue';
  }

  logger.warn('agent run step failed', { runId: run.id, step: step.kind, code: e.code });
  if (attempts < MAX_ATTEMPTS) {
    await setStep(supabase, run.id, step.kind, { work: { ...step.work, attempts } });
    if (step.kind === 'insights' && run.options.chorus) {
      await logEvent(
        supabase,
        run,
        'Chorus gave no usable answer',
        'The everyday engine drafts the insights instead.',
      );
    }
    return 'continue';
  }
  const message = 'The engine gave no answer that could be checked. Nothing was lost: try again.';
  await setStep(supabase, run.id, step.kind, {
    status: 'failed',
    detail: 'No usable answer',
    work: { ...step.work, attempts: 0 },
  });
  await failRun(supabase, run.id, message);
  await logEvent(supabase, run, 'Stopped', message);
  return 'ended';
}
