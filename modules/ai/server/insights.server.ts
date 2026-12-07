import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import {
  loadAISettings,
  loadBriefForAi,
  loadEligibleEvidence,
} from '../repositories/ai.repository';
import {
  draftInsightsV1,
  insightContradictIds,
  insightSupportIds,
  insightThemeIds,
  type DraftInsightsInput,
} from '../tasks/draft-insights.v1';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * Insight drafts for a project (roadmap Phase 4b). Sends each accepted theme
 * that has no insight yet, with its observations and the accepted quotes
 * behind them, plus the project's other accepted quotes (to find ones that
 * push back). Saves each draft as a suggested insight linked to its theme,
 * with supporting and contradicting quotes as suggested evidence links.
 */

export interface InsightDraftResult {
  runId: string;
  created: number;
  dropped: number;
  costUsd: number;
}

type Row = Record<string, unknown>;

const MAX_EVIDENCE = 400;

export async function runInsightDrafts(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; onStep?: OnStep },
): Promise<InsightDraftResult> {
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
    'Collecting your accepted themes and their quotes',
    async () => {
      const [settings, eligible, themes, insights, participants, studies] = await Promise.all([
        loadAISettings(supabase, project.workspace_id as string),
        loadEligibleEvidence(supabase, args.projectId),
        select(
          supabase
            .from('themes')
            .select(
              'id, name, created_at, theme_observations(validation_status, observations(id, content, validation_status, evidence_links(evidence_id, stance, validation_status)))',
            )
            .eq('project_id', args.projectId)
            .eq('validation_status', 'accepted')
            .order('created_at')
            .limit(40),
        ),
        select(
          supabase
            .from('insights')
            .select('statement, validation_status, insight_themes(theme_id)')
            .eq('project_id', args.projectId)
            .neq('validation_status', 'rejected')
            .limit(200),
        ),
        supabase
          .from('participants')
          .select('id', { count: 'exact', head: true })
          .eq('project_id', args.projectId)
          .then(({ count }) => count ?? 0),
        select(supabase.from('studies').select('goal').eq('project_id', args.projectId)),
      ]);

      const accepted = new Map(
        eligible.filter((e) => e.validationStatus === 'accepted').map((e) => [e.evidenceId, e]),
      );
      const drafted = new Set(
        insights.flatMap((i) =>
          ((i['insight_themes'] as Row[] | null) ?? []).map((l) => l['theme_id'] as string),
        ),
      );
      let skippedThemes = 0;
      const picked: DraftInsightsInput['themes'] = [];
      for (const t of themes) {
        if (drafted.has(t['id'] as string)) continue;
        const observations = ((t['theme_observations'] as Row[] | null) ?? [])
          .filter((m) => m['validation_status'] === 'accepted')
          .map((m) => m['observations'] as Row | null)
          .filter((o): o is Row => !!o && o['validation_status'] === 'accepted');
        const evidenceIds = [
          ...new Set(
            observations.flatMap((o) =>
              ((o['evidence_links'] as Row[] | null) ?? [])
                .filter((l) => l['stance'] === 'supports' && l['validation_status'] === 'accepted')
                .map((l) => l['evidence_id'] as string)
                .filter((id) => accepted.has(id)),
            ),
          ),
        ];
        if (observations.length === 0 || evidenceIds.length === 0) {
          skippedThemes++;
          continue;
        }
        picked.push({
          id: t['id'] as string,
          name: t['name'] as string,
          observations: observations.map((o) => o['content'] as string).slice(0, 30),
          evidenceIds,
        });
      }
      if (picked.length === 0) {
        throw new AIRunError(
          'invalid_input',
          themes.length === 0
            ? 'Accept a theme first. Insights are drafted from accepted themes.'
            : 'Every accepted theme already has an insight. Accept a new theme to draft another.',
        );
      }
      // Theme quotes first, then the rest of the project's accepted quotes (for push-back).
      const inThemes = new Set(picked.flatMap((t) => t.evidenceIds));
      const ordered = [
        ...[...accepted.values()].filter((e) => inThemes.has(e.evidenceId)),
        ...[...accepted.values()].filter((e) => !inThemes.has(e.evidenceId)),
      ].slice(0, MAX_EVIDENCE);
      const kept = new Set(ordered.map((e) => e.evidenceId));
      const brief = await loadBriefForAi(supabase, args.projectId);
      const studyGoal: string | null =
        studies.length === 1 ? ((studies[0]!['goal'] as string | null) ?? null) : null;
      const input: DraftInsightsInput = {
        // The decision the brief says this informs gives insight wording a direction.
        studyGoal: studyGoal ?? brief?.decision ?? brief?.goal ?? null,
        totalParticipants: participants,
        existing: insights.map((i) => i['statement'] as string),
        evidence: ordered.map((e) => ({
          id: e.evidenceId,
          participant: e.participantLabel,
          text: e.content,
        })),
        themes: picked
          .map((t) => ({ ...t, evidenceIds: t.evidenceIds.filter((id) => kept.has(id)) }))
          .filter((t) => t.evidenceIds.length > 0),
      };
      return { settings, input, skippedThemes };
    },
    ({ input, skippedThemes }) =>
      `${input.themes.length} ${input.themes.length === 1 ? 'theme' : 'themes'} to draft from, with ${input.evidence.length} accepted ${input.evidence.length === 1 ? 'quote' : 'quotes'} in the project.${skippedThemes ? ` ${skippedThemes} left out: no quotes AI may read.` : ''}`,
  );

  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Drafting a finding for each theme with Resigna Basic'
      : `Drafting insights with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: draftInsightsV1,
        input,
        provider,
      }),
    (run) => {
      const n = run.output.insights.length;
      const against = run.output.insights.reduce((sum, d) => sum + d.contradicts.length, 0);
      return `Drafted ${n} ${n === 1 ? 'insight' : 'insights'}. ${
        against
          ? `Found ${against} ${against === 1 ? 'quote that pushes' : 'quotes that push'} back.`
          : 'No quotes push back.'
      }`;
    },
  );

  const result: InsightDraftResult = {
    runId: run.runId,
    created: 0,
    dropped: 0,
    costUsd: run.usage.costUsd,
  };

  const drafts = await step(
    'check',
    'Checking each insight cites real quotes and a theme',
    async () =>
      run.output.insights.flatMap((d) => {
        const themeIds = insightThemeIds(d, input);
        const supports = insightSupportIds(d, input);
        if (themeIds.length === 0 || supports.length === 0) {
          result.dropped++;
          return [];
        }
        return [{ d, themeIds, supports, contradicts: insightContradictIds(d, input) }];
      }),
    (list) =>
      `${list.length} ${list.length === 1 ? 'insight rests' : 'insights rest'} on quotes you accepted, each with a confidence level and why.`,
  );

  await step(
    'save',
    'Saving for your review',
    async () => {
      for (const { d, themeIds, supports, contradicts } of drafts) {
        const insightId = crypto.randomUUID();
        const { error } = await supabase.from('insights').insert({
          id: insightId,
          project_id: args.projectId,
          statement: d.statement.trim().slice(0, 1000),
          confidence: d.confidence,
          confidence_basis: d.confidenceBasis,
          origin: 'ai',
          validation_status: 'suggested',
          ai_rationale: d.why,
          ai_run_id: run.runId,
          ai_original: {
            statement: d.statement,
            confidence: d.confidence,
            confidenceBasis: d.confidenceBasis,
          },
          created_by: args.userId,
        });
        if (error) {
          result.dropped++;
          continue;
        }
        const { error: themeError } = await supabase.from('insight_themes').insert(
          themeIds.map((themeId) => ({
            insight_id: insightId,
            theme_id: themeId,
            project_id: args.projectId,
            created_by: args.userId,
          })),
        );
        const { error: linkError } = await supabase.from('evidence_links').insert(
          [
            ...supports.map((id) => ({ id, stance: 'supports' })),
            ...contradicts.map((id) => ({ id, stance: 'contradicts' })),
          ].map(({ id, stance }) => ({
            project_id: args.projectId,
            evidence_id: id,
            insight_id: insightId,
            stance,
            origin: 'ai',
            validation_status: 'suggested',
            ai_rationale: d.why,
            ai_run_id: run.runId,
            created_by: args.userId,
          })),
        );
        if (themeError || linkError) {
          await supabase.from('insights').delete().eq('id', insightId);
          result.dropped++;
          continue;
        }
        result.created++;
      }
    },
    () =>
      result.created === 0
        ? 'Nothing new to draft this time.'
        : `${result.created} ${result.created === 1 ? 'insight is' : 'insights are'} waiting below. Accept, edit or dismiss each one.`,
  );
  return result;
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
