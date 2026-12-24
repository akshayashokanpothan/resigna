import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { sortRuns } from '../domain/run.domain';
import type {
  AgentRun,
  ReviewQuote,
  RunClaim,
  RunDetail,
  RunEvent,
  RunOptions,
  RunStep,
  RunSummary,
  RunTicket,
} from '../types/run.types';

type Row = Record<string, unknown>;

const RUN_COLUMNS =
  'id, project_id, study_id, goal, status, pause_reason, runner, spend_limit_usd, findings_page_id, options, claims, summary, error_message, started_by, created_at, updated_at, finished_at, projects!inner(name, workspace_id), studies(title), agent_run_steps(position, kind, status, engine, detail), ai_runs(cost_usd)';

function fail(error: { message: string }): never {
  throw new AppError({
    code: ErrorCode.RESEARCH_LOAD_FAILED,
    message: error.message,
    cause: error,
  });
}

function mapRun(r: Row): AgentRun {
  const text = (key: string) => (r[key] as string | null) ?? null;
  return {
    id: r['id'] as string,
    projectId: r['project_id'] as string,
    projectName: ((r['projects'] as Row | null)?.['name'] as string | undefined) ?? 'Project',
    studyId: r['study_id'] as string,
    studyTitle: ((r['studies'] as Row | null)?.['title'] as string | undefined) ?? 'Study',
    goal: r['goal'] as AgentRun['goal'],
    status: r['status'] as AgentRun['status'],
    pauseReason: r['pause_reason'] as AgentRun['pauseReason'],
    runner: r['runner'] as AgentRun['runner'],
    spendLimitUsd: Number(r['spend_limit_usd']),
    spentUsd: ((r['ai_runs'] as Row[] | null) ?? []).reduce(
      (sum, a) => sum + Number(a['cost_usd'] ?? 0),
      0,
    ),
    findingsPageId: text('findings_page_id'),
    options: (r['options'] as RunOptions | null) ?? {},
    claims: (r['claims'] as RunClaim[] | null) ?? [],
    summary: (r['summary'] as RunSummary | null) ?? {},
    errorMessage: text('error_message'),
    startedBy: text('started_by'),
    createdAt: r['created_at'] as string,
    updatedAt: r['updated_at'] as string,
    finishedAt: text('finished_at'),
    steps: ((r['agent_run_steps'] as Row[] | null) ?? [])
      .map((s) => s as unknown as RunStep)
      .sort((a, b) => a.position - b.position),
  };
}

/** R-Agent runs as the signed-in person may see them (row-level security). Reads only. */
export class RunRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /** The workspace's newest runs, the ones that need a person first. */
  async list(workspaceId: string): Promise<AgentRun[]> {
    const { data, error } = await this.supabase
      .from('agent_runs')
      .select(RUN_COLUMNS)
      .eq('projects.workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) fail(error);
    return sortRuns(((data ?? []) as unknown as Row[]).map(mapRun));
  }

  async get(runId: string): Promise<RunDetail | null> {
    const [run, events] = await Promise.all([
      this.supabase.from('agent_runs').select(RUN_COLUMNS).eq('id', runId).maybeSingle(),
      this.supabase
        .from('agent_run_events')
        .select('id, title, detail, user_id, created_at')
        .eq('run_id', runId)
        .order('id', { ascending: false })
        .limit(200),
    ]);
    if (run.error) fail(run.error);
    if (events.error) fail(events.error);
    if (!run.data) return null;
    return {
      ...mapRun(run.data as unknown as Row),
      events: ((events.data ?? []) as Row[]).map((e): RunEvent => ({
        id: e['id'] as number,
        title: e['title'] as string,
        detail: (e['detail'] as string | null) ?? null,
        userId: (e['user_id'] as string | null) ?? null,
        createdAt: e['created_at'] as string,
      })),
    };
  }

  async quotes(ids: string[]): Promise<ReviewQuote[]> {
    const { data, error } = await this.supabase
      .from('evidence')
      .select(
        'id, content, source_id, participants(label), research_sources(title, participants(label))',
      )
      .in('id', ids);
    if (error) fail(error);
    const found = new Map(((data ?? []) as unknown as Row[]).map((r) => [r['id'] as string, r]));
    return ids.flatMap((id) => {
      const r = found.get(id);
      if (!r) return [];
      const source = r['research_sources'] as Row | null;
      const person = (r['participants'] ?? source?.['participants']) as Row | null | undefined;
      return [
        {
          id,
          text: r['content'] as string,
          participant: (person?.['label'] as string | undefined) ?? null,
          source: (source?.['title'] as string | undefined) ?? 'Interview',
          sourceId: r['source_id'] as string,
        },
      ];
    });
  }

  async tickets(ids: string[]): Promise<RunTicket[]> {
    const { data, error } = await this.supabase
      .from('insight_tickets')
      .select('id, identifier, title, url, stage')
      .in('id', ids)
      .order('created_at');
    if (error) fail(error);
    return (data ?? []) as RunTicket[];
  }
}
