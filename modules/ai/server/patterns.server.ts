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
  detectPatternsV1,
  patternContradictIds,
  patternSupportIds,
  type DetectPatternsInput,
} from '../tasks/detect-patterns.v1';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * Pattern cards for a project (roadmap Phase 4). Sends the project's accepted
 * quotes that AI may read, each with its source and tags, plus the topics that
 * already have a theme or a card. Saves each pattern as an open card with the
 * quotes behind it. The counts on a card ("3 of 4 sources, 3 of 4
 * participants") are worked out here from the cited quotes, never by a model.
 */

export interface PatternResult {
  runId: string;
  created: number;
  dropped: number;
  costUsd: number;
}

type Row = Record<string, unknown>;

const MAX_EVIDENCE = 600;

export async function runPatternDetection(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; onStep?: OnStep },
): Promise<PatternResult> {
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
    'Collecting the quotes you accepted',
    async () => {
      const [settings, eligible, tagRows, themes, signals, sourceRows, participants, studies] =
        await Promise.all([
          loadAISettings(supabase, project.workspace_id as string),
          loadEligibleEvidence(supabase, args.projectId),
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
              .from('themes')
              .select('name')
              .eq('project_id', args.projectId)
              .neq('validation_status', 'rejected')
              .limit(500),
          ),
          select(
            supabase.from('research_signals').select('topic').eq('project_id', args.projectId),
          ),
          select(
            supabase
              .from('research_sources')
              .select('id, title')
              .eq('project_id', args.projectId)
              .order('created_at')
              .limit(5000),
          ),
          supabase
            .from('participants')
            .select('id', { count: 'exact', head: true })
            .eq('project_id', args.projectId)
            .then(({ count }) => count ?? 0),
          select(
            supabase
              .from('studies')
              .select('goal, research_questions')
              .eq('project_id', args.projectId),
          ),
        ]);

      const tagsOf = new Map<string, string[]>();
      for (const a of tagRows) {
        const name = (a['tags'] as Row | null)?.['name'] as string | undefined;
        if (!name) continue;
        const id = a['evidence_id'] as string;
        tagsOf.set(id, [...(tagsOf.get(id) ?? []), name]);
      }
      const accepted = eligible
        .filter((e) => e.validationStatus === 'accepted')
        .slice(0, MAX_EVIDENCE);
      const sources = sourceRows.length;
      const withQuotes = new Set(accepted.map((e) => e.sourceId));
      if (withQuotes.size < 2) {
        throw new AIRunError(
          'invalid_input',
          notEnoughSourcesMessage(
            sourceRows.map((r) => ({ id: r['id'] as string, title: r['title'] as string })),
            withQuotes,
          ),
        );
      }
      const briefContext = withBriefContext(
        studies.length === 1 ? ((studies[0]!['goal'] as string | null) ?? null) : null,
        studies.flatMap((s) => (s['research_questions'] as string[] | null) ?? []),
        await loadBriefForAi(supabase, args.projectId),
      );
      const input: DetectPatternsInput = {
        ...briefContext,
        existingTopics: [
          ...themes.map((t) => t['name'] as string),
          ...signals.map((s) => s['topic'] as string),
        ].slice(0, 500),
        evidence: accepted.map((e) => ({
          id: e.evidenceId,
          sourceId: e.sourceId,
          participant: e.participantLabel,
          text: e.content,
          tags: [...new Set(tagsOf.get(e.evidenceId) ?? [])],
        })),
      };
      return {
        settings,
        input,
        totals: { sources, participants },
        byId: new Map(accepted.map((e) => [e.evidenceId, e])),
      };
    },
    ({ input }) => {
      const n = new Set(input.evidence.map((e) => e.sourceId)).size;
      return `${input.evidence.length} accepted quotes from ${n} sources can be read.`;
    },
  );

  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Looking for topics across sources with Resigna Basic'
      : `Looking for patterns with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: detectPatternsV1,
        input,
        provider,
      }),
    (run) => {
      const n = run.output.patterns.length;
      return n === 0
        ? 'No new topic comes up in more than one source yet.'
        : `Found ${n} possible ${n === 1 ? 'pattern' : 'patterns'}.`;
    },
  );

  const result: PatternResult = {
    runId: run.runId,
    created: 0,
    dropped: 0,
    costUsd: run.usage.costUsd,
  };

  const cards = await step(
    'check',
    'Checking each pattern rests on quotes from two or more sources',
    async () =>
      run.output.patterns.flatMap((p) => {
        const supports = patternSupportIds(p, input);
        const people = new Set(
          supports.map((id) => byId.get(id)?.participantId).filter((x): x is string => !!x),
        );
        const sources = new Set(supports.map((id) => byId.get(id)?.sourceId).filter(Boolean));
        if (sources.size < 2) {
          result.dropped++;
          return [];
        }
        return [
          {
            p,
            supports,
            contradicts: patternContradictIds(p, input),
            sourceCount: sources.size,
            participantCount: people.size,
          },
        ];
      }),
    (list) =>
      `${list.length} ${list.length === 1 ? 'pattern comes' : 'patterns come'} up in two or more sources; counts are worked out from the quotes.`,
  );

  await step(
    'save',
    'Saving the cards for your review',
    async () => {
      for (const c of cards) {
        const signalId = crypto.randomUUID();
        const { error } = await supabase.from('research_signals').insert({
          id: signalId,
          project_id: args.projectId,
          kind: 'pattern',
          topic: c.p.topic.trim().slice(0, 120),
          rationale: c.p.why.trim().slice(0, 600),
          source_count: c.sourceCount,
          total_sources: Math.max(totals.sources, c.sourceCount),
          participant_count: c.participantCount,
          total_participants: Math.max(totals.participants, c.participantCount),
          ai_run_id: run.runId,
          created_by: args.userId,
        });
        if (error) {
          // Most often the topic already has a card (unique per project).
          result.dropped++;
          continue;
        }
        const { error: linkError } = await supabase.from('research_signal_evidence').insert(
          [
            ...c.supports.map((id) => ({ id, stance: 'supports' })),
            ...c.contradicts.map((id) => ({ id, stance: 'contradicts' })),
          ].map(({ id, stance }, position) => ({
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
        result.created++;
      }
    },
    () =>
      result.created === 0
        ? 'Nothing new to show this time.'
        : `${result.created} ${result.created === 1 ? 'card is' : 'cards are'} waiting above the board. Review the evidence, make a theme or dismiss each one.`,
  );
  return result;
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

/**
 * Why Find patterns can't start yet, in the researcher's terms: which sources
 * already have accepted quotes and which one to open next. A source counts only
 * once it has quotes the researcher accepted and AI may read.
 */
export function notEnoughSourcesMessage(
  sources: { id: string; title: string }[],
  withQuotes: Set<string>,
): string {
  const why = 'A pattern is something that comes up in at least two sources.';
  const how = 'choose Find evidence, then accept the quotes that matter.';
  if (sources.length === 0) return `Add at least two sources first. ${why}`;
  if (sources.length === 1) return `Add a second source first. ${why}`;
  const done = sources.find((s) => withQuotes.has(s.id));
  const next = sources.find((s) => !withQuotes.has(s.id))!;
  return done
    ? `Only “${done.title}” has accepted quotes so far. Open another source, such as “${next.title}”, ${how} ${why}`
    : `None of your ${sources.length} sources has accepted quotes yet. Open “${next.title}”, ${how} Then do the same for one more source. ${why}`;
}
