import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import {
  loadAISettings,
  loadBriefForAi,
  loadEligibleEvidence,
} from '../repositories/ai.repository';
import {
  contradictionSides,
  contradictionThemeId,
  findGapsV1,
  gapSupportIds,
  gapThemeId,
  type FindGapsInput,
} from '../tasks/find-gaps.v1';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * Research-gap and contradiction cards for a project (roadmap Phase 5b).
 * Sends the studies' research questions, the accepted themes with their
 * quotes, and the accepted quotes AI may read. Open gap and contradiction
 * cards from the last check are replaced, so the list reflects the research
 * as it is now; dismissed ones stay dismissed. Counts are worked out here.
 */

export interface GapResult {
  runId: string;
  gaps: number;
  contradictions: number;
  dropped: number;
  costUsd: number;
}

type Row = Record<string, unknown>;

const MAX_EVIDENCE = 600;

export async function runGapCheck(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; onStep?: OnStep },
): Promise<GapResult> {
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

  const { settings, input, totals, byId } = await step(
    'access',
    'Collecting your research questions, themes and accepted quotes',
    async () => {
      const [settings, eligible, themes, signals, sources, participants, studies] =
        await Promise.all([
          loadAISettings(supabase, project.workspace_id as string),
          loadEligibleEvidence(supabase, args.projectId),
          select(
            supabase
              .from('themes')
              .select(
                'id, name, theme_observations(validation_status, observations(validation_status, evidence_links(evidence_id, stance, validation_status)))',
              )
              .eq('project_id', args.projectId)
              .eq('validation_status', 'accepted')
              .order('created_at')
              .limit(200),
          ),
          select(
            supabase
              .from('research_signals')
              .select('topic, kind, status')
              .eq('project_id', args.projectId)
              .in('kind', ['gap', 'contradiction'])
              .neq('status', 'open'),
          ),
          supabase
            .from('research_sources')
            .select('id', { count: 'exact', head: true })
            .eq('project_id', args.projectId)
            .then(({ count }) => count ?? 0),
          supabase
            .from('participants')
            .select('id', { count: 'exact', head: true })
            .eq('project_id', args.projectId)
            .then(({ count }) => count ?? 0),
          select(
            supabase.from('studies').select('research_questions').eq('project_id', args.projectId),
          ),
        ]);

      const accepted = eligible
        .filter((e) => e.validationStatus === 'accepted')
        .slice(0, MAX_EVIDENCE);
      if (accepted.length === 0) {
        throw new AIRunError(
          'invalid_input',
          'Accept some quotes first. Gaps are found by comparing your questions with the evidence.',
        );
      }
      const ids = new Set(accepted.map((e) => e.evidenceId));
      const input: FindGapsInput = {
        // The study questions plus the project brief's: a gap card then says which brief
        // question the evidence doesn't answer yet.
        researchQuestions: [
          ...new Set([
            ...studies.flatMap((s) => (s['research_questions'] as string[] | null) ?? []),
            ...((await loadBriefForAi(supabase, args.projectId))?.questions ?? []),
          ]),
        ]
          .map((q) => q.trim())
          .filter(Boolean)
          .slice(0, 50),
        totalParticipants: participants,
        themes: themes.map((t) => ({
          id: t['id'] as string,
          name: t['name'] as string,
          evidenceIds: [
            ...new Set(
              ((t['theme_observations'] as Row[] | null) ?? [])
                .filter((m) => m['validation_status'] === 'accepted')
                .map((m) => m['observations'] as Row | null)
                .filter((o): o is Row => !!o && o['validation_status'] === 'accepted')
                .flatMap((o) =>
                  ((o['evidence_links'] as Row[] | null) ?? [])
                    .filter(
                      (l) => l['stance'] === 'supports' && l['validation_status'] === 'accepted',
                    )
                    .map((l) => l['evidence_id'] as string),
                )
                .filter((id) => ids.has(id)),
            ),
          ],
        })),
        // Dismissed or themed cards: not suggested again. Open ones are replaced below.
        existingTopics: signals.map((s) => s['topic'] as string).slice(0, 500),
        evidence: accepted.map((e) => ({
          id: e.evidenceId,
          sourceId: e.sourceId,
          participant: e.participantLabel,
          text: e.content,
        })),
      };
      return {
        settings,
        input,
        totals: { sources, participants },
        byId: new Map(accepted.map((e) => [e.evidenceId, e])),
      };
    },
    ({ input }) =>
      `${input.researchQuestions.length} research ${input.researchQuestions.length === 1 ? 'question' : 'questions'}, ${input.themes.length} accepted ${input.themes.length === 1 ? 'theme' : 'themes'} and ${input.evidence.length} quotes can be read.`,
  );

  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Comparing your questions and themes with the evidence using Resigna Basic'
      : `Looking for gaps and contradictions with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: findGapsV1,
        input,
        provider,
      }),
    (run) =>
      `Found ${run.output.gaps.length} possible ${run.output.gaps.length === 1 ? 'gap' : 'gaps'} and ${run.output.contradictions.length} ${run.output.contradictions.length === 1 ? 'contradiction' : 'contradictions'}.`,
  );

  const result: GapResult = {
    runId: run.runId,
    gaps: 0,
    contradictions: 0,
    dropped: 0,
    costUsd: run.usage.costUsd,
  };
  const themeName = new Map(input.themes.map((t) => [t.id, t.name]));

  const cards = await step(
    'check',
    'Checking each card cites real quotes and themes',
    async () => {
      const out: {
        kind: 'gap' | 'contradiction';
        topic: string;
        why: string;
        themeId: string | null;
        supports: string[];
        contradicts: string[];
      }[] = [];
      for (const g of run.output.gaps) {
        const themeId = gapThemeId(g, input);
        if (g.theme && !themeId) {
          result.dropped++;
          continue;
        }
        out.push({
          kind: 'gap',
          topic: g.topic,
          why: g.why,
          themeId,
          supports: gapSupportIds(g, input),
          contradicts: [],
        });
      }
      for (const c of run.output.contradictions) {
        const themeId = contradictionThemeId(c, input);
        const sides = contradictionSides(c, input);
        if (!themeId || !sides.supports.length || !sides.contradicts.length) {
          result.dropped++;
          continue;
        }
        out.push({
          kind: 'contradiction',
          topic: themeName.get(themeId)!,
          why: c.why,
          themeId,
          ...sides,
        });
      }
      return out;
    },
    (list) =>
      `${list.length} ${list.length === 1 ? 'card cites' : 'cards cite'} real quotes; counts are worked out from them.`,
  );

  await step(
    'save',
    'Saving the cards for your review',
    async () => {
      // The last check's open cards go; this check's replace them.
      const { error: clearError } = await supabase
        .from('research_signals')
        .delete()
        .eq('project_id', args.projectId)
        .in('kind', ['gap', 'contradiction'])
        .eq('status', 'open');
      if (clearError) throw new Error(clearError.message);

      for (const c of cards) {
        const quoted = [...c.supports, ...c.contradicts]
          .map((id) => byId.get(id))
          .filter((e) => !!e);
        const sources = new Set(quoted.map((e) => e.sourceId)).size;
        const people = new Set(quoted.map((e) => e.participantId).filter(Boolean)).size;
        const signalId = crypto.randomUUID();
        const { error } = await supabase.from('research_signals').insert({
          id: signalId,
          project_id: args.projectId,
          kind: c.kind,
          topic: c.topic.trim().slice(0, 120),
          rationale: c.why.trim().slice(0, 600),
          source_count: sources,
          total_sources: Math.max(totals.sources, sources),
          participant_count: people,
          total_participants: Math.max(totals.participants, people),
          theme_id: c.themeId,
          ai_run_id: run.runId,
          created_by: args.userId,
        });
        if (error) {
          result.dropped++;
          continue;
        }
        const links = [
          ...c.supports.map((id) => ({ id, stance: 'supports' })),
          ...c.contradicts.map((id) => ({ id, stance: 'contradicts' })),
        ];
        if (links.length) {
          const { error: linkError } = await supabase.from('research_signal_evidence').insert(
            links.map(({ id, stance }, position) => ({
              signal_id: signalId,
              evidence_id: id,
              project_id: args.projectId,
              stance,
              position,
            })),
          );
          if (linkError) {
            await supabase.from('research_signals').delete().eq('id', signalId);
            result.dropped++;
            continue;
          }
        }
        if (c.kind === 'gap') result.gaps++;
        else result.contradictions++;
      }
    },
    () =>
      result.gaps + result.contradictions === 0
        ? 'No gaps or contradictions right now.'
        : `${result.gaps} ${result.gaps === 1 ? 'gap' : 'gaps'} and ${result.contradictions} ${result.contradictions === 1 ? 'contradiction' : 'contradictions'} are waiting above the board.`,
  );
  return result;
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
