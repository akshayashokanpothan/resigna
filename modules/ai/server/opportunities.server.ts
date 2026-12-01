import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import { loadAISettings } from '../repositories/ai.repository';
import {
  opportunityInsightIds,
  suggestOpportunitiesV1,
  type SuggestOpportunitiesInput,
} from '../tasks/suggest-opportunities.v1';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * "How might we" suggestions for a project (roadmap Phase 6a). Sends each
 * accepted insight that no opportunity comes from yet (a dismissed
 * suggestion counts, so it isn't suggested again), with its theme names.
 * Saves each suggestion as a suggested how-might-we opportunity linked to
 * its insights. No quotes are sent: insights carry their own evidence.
 */

export interface OpportunityRunResult {
  runId: string;
  created: number;
  dropped: number;
  costUsd: number;
}

type Row = Record<string, unknown>;

const MAX_INSIGHTS = 60;

export async function runOpportunitySuggestions(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; onStep?: OnStep },
): Promise<OpportunityRunResult> {
  const step = stepper(args.onStep);
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, workspace_id, status')
    .eq('id', args.projectId)
    .maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new AIRunError('invalid_input', 'Project not found.');
  if (project.status === 'archived')
    throw new AIRunError('invalid_input', 'This project is archived.');

  const { settings, input } = await step(
    'access',
    'Collecting your accepted insights',
    async () => {
      const [settings, insights, opportunities] = await Promise.all([
        loadAISettings(supabase, project.workspace_id as string),
        select(
          supabase
            .from('insights')
            .select(
              'id, statement, insight_themes(themes(name)), opportunity_insights(opportunity_id)',
            )
            .eq('project_id', args.projectId)
            .eq('validation_status', 'accepted')
            .order('created_at')
            .limit(200),
        ),
        select(
          supabase
            .from('opportunities')
            .select('title, validation_status')
            .eq('project_id', args.projectId)
            .limit(200),
        ),
      ]);
      if (insights.length === 0) {
        throw new AIRunError(
          'invalid_input',
          'Accept an insight first. Opportunities are suggested from accepted insights.',
        );
      }
      const open = insights.filter(
        (i) => ((i['opportunity_insights'] as Row[] | null) ?? []).length === 0,
      );
      if (open.length === 0) {
        throw new AIRunError(
          'invalid_input',
          'Every accepted insight already has an opportunity. Accept a new insight to get more.',
        );
      }
      const input: SuggestOpportunitiesInput = {
        existing: opportunities
          .filter((o) => o['validation_status'] !== 'rejected')
          .map((o) => o['title'] as string),
        insights: open.slice(0, MAX_INSIGHTS).map((i) => ({
          id: i['id'] as string,
          statement: i['statement'] as string,
          themes: ((i['insight_themes'] as Row[] | null) ?? [])
            .map((t) => (t['themes'] as Row | null)?.['name'] as string | undefined)
            .filter((n): n is string => !!n),
        })),
      };
      return { settings, input };
    },
    ({ input }) =>
      `${input.insights.length} accepted ${input.insights.length === 1 ? 'insight has' : 'insights have'} no opportunity yet.`,
  );

  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Framing a “How might we” for each problem with Resigna Basic'
      : `Framing opportunities with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: suggestOpportunitiesV1,
        input,
        provider,
      }),
    (run) => {
      const n = run.output.opportunities.length;
      return `Suggested ${n} ${n === 1 ? 'opportunity' : 'opportunities'}.`;
    },
  );

  const result: OpportunityRunResult = {
    runId: run.runId,
    created: 0,
    dropped: 0,
    costUsd: run.usage.costUsd,
  };

  const suggestions = await step(
    'check',
    'Checking each one comes from real insights',
    async () =>
      run.output.opportunities.flatMap((s) => {
        const insightIds = opportunityInsightIds(s, input);
        if (insightIds.length === 0) {
          result.dropped++;
          return [];
        }
        return [{ s, insightIds }];
      }),
    (list) =>
      `${list.length} ${list.length === 1 ? 'opportunity comes' : 'opportunities come'} from insights you accepted.`,
  );

  await step(
    'save',
    'Saving for your review',
    async () => {
      for (const { s, insightIds } of suggestions) {
        const opportunityId = crypto.randomUUID();
        const { error } = await supabase.from('opportunities').insert({
          id: opportunityId,
          project_id: args.projectId,
          kind: 'how_might_we',
          title: s.statement.trim().slice(0, 500),
          origin: 'ai',
          validation_status: 'suggested',
          ai_rationale: s.why,
          ai_run_id: run.runId,
          ai_original: { statement: s.statement },
          created_by: args.userId,
        });
        if (error) {
          result.dropped++;
          continue;
        }
        const { error: linkError } = await supabase.from('opportunity_insights').insert(
          insightIds.map((insightId) => ({
            opportunity_id: opportunityId,
            insight_id: insightId,
            project_id: args.projectId,
            created_by: args.userId,
          })),
        );
        if (linkError) {
          await supabase.from('opportunities').delete().eq('id', opportunityId);
          result.dropped++;
          continue;
        }
        result.created++;
      }
    },
    () =>
      result.created === 0
        ? 'Nothing new to suggest this time.'
        : `${result.created} ${result.created === 1 ? 'opportunity is' : 'opportunities are'} waiting below. Accept, edit or dismiss each one.`,
  );
  return result;
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
