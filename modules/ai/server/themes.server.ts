import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import {
  loadAISettings,
  loadBriefForAi,
  loadEligibleEvidence,
  withBriefContext,
} from '../repositories/ai.repository';
import {
  additionIds,
  suggestThemesV1,
  themeObservationIds,
  type SuggestThemesInput,
} from '../tasks/suggest-themes.v1';
import { hasWords } from '../tasks/meaningful';
import { AIRunError } from './pipeline';
import { stepper, type OnStep } from './suggestions.server';
import { runAITask } from './run-task.server';

/**
 * Theme suggestions for a project (roadmap Phase 4b). Sends the accepted
 * observations that aren't in a theme yet, each with its evidence, and the
 * accepted themes they could join, through the guarded pipeline. Saves each
 * new observation suggested into an existing theme, and each new theme and its
 * grouping, as suggestions (origin 'ai', validation_status 'suggested'). A
 * person reviews them on the Themes board; accepted themes never change on
 * their own. Observations with any evidence AI may not read are left out.
 */

export interface ThemeSuggestionResult {
  runId: string;
  created: number;
  /** New observations suggested into existing themes. */
  added: number;
  /** Observations left out because some of their evidence can't go to AI. */
  skipped: number;
  dropped: number;
  costUsd: number;
}

type Row = Record<string, unknown>;

const MAX_OBSERVATIONS = 300;

export async function runThemeSuggestions(
  supabase: SupabaseClient,
  args: {
    projectId: string;
    userId: string;
    onStep?: OnStep;
    /** R-Agent runs only: also group this study's AI observations that wait for review. */
    unreviewedOfStudy?: string;
  },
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
  const { settings, unsorted, skipped, themes, targets, rejectedPairs, studies } = await step(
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
              'id, kind, content, created_at, origin, validation_status, study_id, evidence_links(evidence_id, validation_status), tag_assignments(validation_status, tags(name))',
            )
            .eq('project_id', args.projectId)
            .in(
              'validation_status',
              args.unreviewedOfStudy ? ['accepted', 'suggested'] : ['accepted'],
            )
            .order('created_at')
            .limit(1000),
        ).then((rows) =>
          rows.filter(
            (o) =>
              o['validation_status'] === 'accepted' ||
              (o['origin'] === 'ai' && o['study_id'] === args.unreviewedOfStudy),
          ),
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
      const tagsOf = (o: Row, evidenceIds: string[]) => {
        const own = ((o['tag_assignments'] as Row[] | null) ?? [])
          .filter((a) => a['validation_status'] === 'accepted')
          .map((a) => (a['tags'] as Row | null)?.['name'] as string | undefined)
          .filter((n): n is string => !!n);
        return [...new Set([...own, ...evidenceIds.flatMap((e) => tagsOfEvidence.get(e) ?? [])])];
      };
      const evidenceIdsOf = (o: Row) => [
        ...new Set(
          ((o['evidence_links'] as Row[] | null) ?? [])
            .filter((l) => l['validation_status'] !== 'rejected' && l['evidence_id'])
            .map((l) => l['evidence_id'] as string),
        ),
      ];
      const observationById = new Map(observations.map((o) => [o['id'] as string, o]));

      // Accepted themes new observations can join, with their accepted observations.
      const targets: SuggestThemesInput['themes'] = themes
        .filter((t) => t['validation_status'] === 'accepted')
        .slice(0, 200)
        .map((t) => ({
          id: t['id'] as string,
          name: t['name'] as string,
          observations: ((t['theme_observations'] as Row[] | null) ?? [])
            .filter((l) => l['validation_status'] === 'accepted')
            .map((l) => observationById.get(l['observation_id'] as string))
            .filter((o): o is Row => !!o)
            .map((o) => ({ text: o['content'] as string, tags: tagsOf(o, evidenceIdsOf(o)) })),
        }));
      // A dismissed move isn't suggested again.
      const rejectedPairs = new Set(
        themes.flatMap((t) =>
          ((t['theme_observations'] as Row[] | null) ?? [])
            .filter((l) => l['validation_status'] === 'rejected')
            .map((l) => `${t['id'] as string}:${l['observation_id'] as string}`),
        ),
      );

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
        // Older runs could save "..." as an observation; grouping those only makes a "..." theme.
        if (grouped.has(id) || !hasWords(o['content'] as string)) continue;
        const evidenceIds = evidenceIdsOf(o);
        const evidence = evidenceIds.map((e) => evidenceById.get(e));
        if (evidence.length === 0 || evidence.some((e) => !e)) {
          skipped++;
          continue;
        }
        const tags = tagsOf(o, evidenceIds);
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

      if (unsorted.length < (targets.length > 0 ? 1 : 2)) {
        throw new AIRunError(
          'invalid_input',
          grouped.size > 0
            ? 'Every observation is already in a theme, so there is nothing new to sort.'
            : 'Accept at least two observations first. Themes group observations that share a pattern.',
        );
      }

      return { settings, unsorted, skipped, themes, targets, rejectedPairs, studies };
    },
    ({ unsorted, skipped, targets }) =>
      `${unsorted.length} new ${unsorted.length === 1 ? 'observation' : 'observations'} to sort${
        targets.length
          ? ` into your ${targets.length} ${targets.length === 1 ? 'theme' : 'themes'} or new ones`
          : ''
      }.${skipped ? ` ${skipped} left out: some of their evidence can't go to AI.` : ''}`,
  );

  const briefContext = withBriefContext(
    studies.length === 1 ? ((studies[0]!['goal'] as string | null) ?? null) : null,
    studies.flatMap((s) => (s['research_questions'] as string[] | null) ?? []),
    await loadBriefForAi(supabase, args.projectId),
  );
  const input: SuggestThemesInput = {
    ...briefContext,
    existingThemes: themes.map((t) => t['name'] as string),
    themes: targets,
    observations: unsorted.slice(0, MAX_OBSERVATIONS),
  };
  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Grouping by shared tags and words with Resigna Basic'
      : `Looking for patterns with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: suggestThemesV1,
        input,
        provider,
      }),
    (run) => {
      const n = run.output.themes.length;
      const a = run.output.additions.length;
      const found = `${n} possible new ${n === 1 ? 'theme' : 'themes'}`;
      return targets.length
        ? `${a} ${a === 1 ? 'observation fits' : 'observations fit'} an existing theme; ${found}.`
        : `Found ${found.replace(' new', '')}.`;
    },
  );

  const result: ThemeSuggestionResult = {
    runId: run.runId,
    created: 0,
    added: 0,
    skipped,
    dropped: 0,
    costUsd: run.usage.costUsd,
  };

  const { additions, groups } = await step(
    'check',
    'Checking each suggestion uses real observations and themes',
    async () => {
      const placed = new Set<string>();
      const additions = run.output.additions.flatMap((a) => {
        const ids = additionIds(a, input);
        if (
          !ids ||
          placed.has(ids.observationId) ||
          rejectedPairs.has(`${ids.themeId}:${ids.observationId}`)
        ) {
          result.dropped++;
          return [];
        }
        placed.add(ids.observationId);
        return [{ ...ids, why: a.why }];
      });
      const groups = run.output.themes.flatMap((t) => {
        // One theme per observation in a run, so two suggestions never fight over a card.
        const ids = themeObservationIds(t, input).filter((id) => !placed.has(id));
        if (ids.length < 2) {
          result.dropped++;
          return [];
        }
        ids.forEach((id) => placed.add(id));
        return [{ t, ids }];
      });
      return { additions, groups };
    },
    ({ additions, groups }) => {
      const n = groups.reduce((sum, g) => sum + g.ids.length, 0);
      const left = input.observations.length - n - additions.length;
      const parts = [
        additions.length
          ? `${additions.length} ${additions.length === 1 ? 'goes' : 'go'} into existing themes`
          : null,
        groups.length || !additions.length
          ? `${groups.length} new ${groups.length === 1 ? 'theme groups' : 'themes group'} ${n}`
          : null,
        `${left} ${left === 1 ? 'stays' : 'stay'} unsorted`,
      ].filter(Boolean);
      return `${parts.join('; ')}.`;
    },
  );

  await step(
    'save',
    'Saving for your review',
    async () => {
      const sizes = new Map(targets.map((t) => [t.id, t.observations.length]));
      for (const a of additions) {
        const position = sizes.get(a.themeId) ?? 0;
        sizes.set(a.themeId, position + 1);
        const { error } = await supabase.from('theme_observations').insert({
          theme_id: a.themeId,
          observation_id: a.observationId,
          project_id: args.projectId,
          position,
          origin: 'ai',
          validation_status: 'suggested',
          ai_rationale: a.why,
          ai_run_id: run.runId,
          created_by: args.userId,
        });
        if (error) result.dropped++;
        else result.added++;
      }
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
    () => {
      if (result.created === 0 && result.added === 0) return 'Nothing new to suggest this time.';
      const parts = [
        result.added
          ? `${result.added} ${result.added === 1 ? 'observation is' : 'observations are'} suggested into your themes`
          : null,
        result.created
          ? `${result.created} new ${result.created === 1 ? 'theme is' : 'themes are'} waiting on the board`
          : null,
      ].filter(Boolean);
      return `${parts.join(' and ')}. Accept or dismiss each one.`;
    },
  );
  return result;
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
