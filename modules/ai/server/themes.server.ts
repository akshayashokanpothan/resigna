import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import { loadAISettings, loadEligibleEvidence } from '../repositories/ai.repository';
import {
  suggestThemesV1,
  themeObservationIds,
  type SuggestThemesInput,
} from '../tasks/suggest-themes.v1';
import { AIRunError } from './pipeline';
import { stepper, type OnStep } from './suggestions.server';
import { runAITask } from './run-task.server';

/**
 * Theme suggestions for a project (roadmap Phase 4b). Sends the accepted
 * observations that aren't in a theme yet, each with its evidence, through the
 * guarded pipeline, then saves each theme and its grouping as suggestions
 * (origin 'ai', validation_status 'suggested'). A person reviews them on the
 * Themes board. Observations with any evidence AI may not read are left out.
 */

export interface ThemeSuggestionResult {
  runId: string;
  created: number;
  /** Observations left out because some of their evidence can't go to AI. */
  skipped: number;
  dropped: number;
  costUsd: number;
}

type Row = Record<string, unknown>;

const MAX_OBSERVATIONS = 300;

export async function runThemeSuggestions(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; onStep?: OnStep },
): Promise<ThemeSuggestionResult> {
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, workspace_id, status')
    .eq('id', args.projectId)
    .maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new AIRunError('invalid_input', 'Project not found.');
  if (project.status === 'archived')
    throw new AIRunError('invalid_input', 'This project is archived.');

  const step = stepper(args.onStep);
  const { settings, unsorted, skipped, themes, studies } = await step(
    'access',
    'Collecting observations that aren’t in a theme',
    async () => {
      const [settings, eligible, observations, themes, evidenceTags, studies] = await Promise.all([
        loadAISettings(supabase, project.workspace_id as string),
        loadEligibleEvidence(supabase, args.projectId),
        select(
          supabase
            .from('observations')
            .select(
              'id, kind, content, created_at, evidence_links(evidence_id, validation_status), tag_assignments(validation_status, tags(name))',
            )
            .eq('project_id', args.projectId)
            .eq('validation_status', 'accepted')
            .order('created_at')
            .limit(1000),
        ),
        select(
          supabase
            .from('themes')
            .select(
              'id, name, validation_status, theme_observations(observation_id, validation_status)',
            )
            .eq('project_id', args.projectId)
            .neq('validation_status', 'rejected')
            .limit(500),
        ),
        select(
          supabase
            .from('tag_assignments')
            .select('evidence_id, tags(name)')
            .eq('project_id', args.projectId)
            .eq('validation_status', 'accepted')
            .not('evidence_id', 'is', null)
            .limit(5000),
        ),
        select(
          supabase
            .from('studies')
            .select('goal, research_questions')
            .eq('project_id', args.projectId),
        ),
      ]);

      const evidenceById = new Map(eligible.map((e) => [e.evidenceId, e]));
      const tagsOfEvidence = new Map<string, string[]>();
      for (const a of evidenceTags) {
        const name = (a['tags'] as Row | null)?.['name'] as string | undefined;
        if (!name) continue;
        const id = a['evidence_id'] as string;
        tagsOfEvidence.set(id, [...(tagsOfEvidence.get(id) ?? []), name]);
      }
      const grouped = new Set(
        themes.flatMap((t) =>
          ((t['theme_observations'] as Row[] | null) ?? [])
            .filter((l) => l['validation_status'] !== 'rejected')
            .map((l) => l['observation_id'] as string),
        ),
      );

      let skipped = 0;
      const unsorted: SuggestThemesInput['observations'] = [];
      for (const o of observations) {
        const id = o['id'] as string;
        if (grouped.has(id)) continue;
        const evidenceIds = [
          ...new Set(
            ((o['evidence_links'] as Row[] | null) ?? [])
              .filter((l) => l['validation_status'] !== 'rejected' && l['evidence_id'])
              .map((l) => l['evidence_id'] as string),
          ),
        ];
        const evidence = evidenceIds.map((e) => evidenceById.get(e));
        if (evidence.length === 0 || evidence.some((e) => !e)) {
          skipped++;
          continue;
        }
        const own = ((o['tag_assignments'] as Row[] | null) ?? [])
          .filter((a) => a['validation_status'] === 'accepted')
          .map((a) => (a['tags'] as Row | null)?.['name'] as string | undefined)
          .filter((n): n is string => !!n);
        const tags = [
          ...new Set([...own, ...evidenceIds.flatMap((e) => tagsOfEvidence.get(e) ?? [])]),
        ];
        unsorted.push({
          id,
          kind: (o['kind'] as string | null) ?? null,
          text: o['content'] as string,
          tags,
          participants: [
            ...new Set(evidence.map((e) => e!.participantLabel).filter((l): l is string => !!l)),
          ],
          evidence: evidence.slice(0, 10).map((e) => ({ id: e!.evidenceId, text: e!.content })),
        });
      }

      if (unsorted.length < 2) {
        throw new AIRunError(
          'invalid_input',
          grouped.size > 0
            ? 'Fewer than two observations are outside a theme, so there is nothing new to group.'
            : 'Accept at least two observations first. Themes group observations that share a pattern.',
        );
      }

      return { settings, unsorted, skipped, themes, studies };
    },
    ({ unsorted, skipped }) =>
      `${unsorted.length} accepted observations can be grouped.${skipped ? ` ${skipped} left out: some of their evidence can't go to AI.` : ''}`,
  );

  const input: SuggestThemesInput = {
    studyGoal: studies.length === 1 ? ((studies[0]!['goal'] as string | null) ?? null) : null,
    researchQuestions: studies.flatMap((s) => (s['research_questions'] as string[] | null) ?? []),
    existingThemes: themes.map((t) => t['name'] as string),
    observations: unsorted.slice(0, MAX_OBSERVATIONS),
  };
  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.free
      ? 'Grouping by shared tags and words with Resigna Basic'
      : 'Looking for patterns with Claude',
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: suggestThemesV1,
        input,
        provider,
      }),
    (run) =>
      `Found ${run.output.themes.length} possible ${run.output.themes.length === 1 ? 'theme' : 'themes'}.`,
  );

  const result: ThemeSuggestionResult = {
    runId: run.runId,
    created: 0,
    skipped,
    dropped: 0,
    costUsd: run.usage.costUsd,
  };

  const groups = await step(
    'check',
    'Checking each theme groups real observations',
    async () => {
      const placed = new Set<string>();
      return run.output.themes.flatMap((t) => {
        // One theme per observation in a run, so two suggestions never fight over a card.
        const ids = themeObservationIds(t, input).filter((id) => !placed.has(id));
        if (ids.length < 2) {
          result.dropped++;
          return [];
        }
        ids.forEach((id) => placed.add(id));
        return [{ t, ids }];
      });
    },
    (list) => {
      const n = list.reduce((sum, g) => sum + g.ids.length, 0);
      return `${list.length} ${list.length === 1 ? 'theme groups' : 'themes group'} ${n} observations; ${input.observations.length - n} stay unsorted.`;
    },
  );

  await step(
    'save',
    'Saving for your review',
    async () => {
      for (const { t, ids } of groups) {
        const themeId = crypto.randomUUID();
        const { error } = await supabase.from('themes').insert({
          id: themeId,
          project_id: args.projectId,
          name: t.name.trim().slice(0, 200),
          origin: 'ai',
          validation_status: 'suggested',
          ai_rationale: t.why,
          ai_run_id: run.runId,
          ai_original: { name: t.name, observations: ids },
          created_by: args.userId,
        });
        if (error) {
          result.dropped++;
          continue;
        }
        const { error: linkError } = await supabase.from('theme_observations').insert(
          ids.map((observationId, position) => ({
            theme_id: themeId,
            observation_id: observationId,
            project_id: args.projectId,
            position,
            origin: 'ai',
            validation_status: 'suggested',
            ai_rationale: t.why,
            ai_run_id: run.runId,
            created_by: args.userId,
          })),
        );
        if (linkError) {
          await supabase.from('themes').delete().eq('id', themeId);
          result.dropped++;
          continue;
        }
        result.created++;
      }
    },
    () =>
      result.created === 0
        ? 'Nothing new to suggest this time.'
        : `${result.created} ${result.created === 1 ? 'theme is' : 'themes are'} waiting on the board. Accept, rename or dismiss each one.`,
  );
  return result;
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
