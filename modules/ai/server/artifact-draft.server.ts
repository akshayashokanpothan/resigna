import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import { loadAISettings, loadEligibleEvidence } from '../repositories/ai.repository';
import {
  CONTEXT_SECTIONS,
  DRAFT_ARTIFACT_TYPES,
  DRAFT_SECTIONS,
  draftArtifactV1,
  lineInsightIds,
  lineOpportunityIds,
  lineQuoteIds,
  type DraftArtifactInput,
  type DraftArtifactType,
} from '../tasks/draft-artifact.v1';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * A journey map, report, summary or opportunity map draft (roadmap Phase 6c).
 * Sends the project's accepted insights, accepted opportunities, the accepted
 * quotes behind the insights that AI may read (consent filtered), and the
 * studies' goals and methods. Returns the draft with every citation resolved
 * to ids. Nothing is saved: the researcher reviews the draft and saves it.
 */

export interface ArtifactDraftLine {
  section: string;
  text: string;
  insightIds: string[];
  opportunityIds: string[];
  evidenceIds: string[];
  stage?: string;
}

export interface ArtifactDraft {
  type: DraftArtifactType;
  name: string;
  summary: string;
  basedOn: string;
  stages: { id: string; name: string }[];
  lines: ArtifactDraftLine[];
}

export interface ArtifactDraftResult {
  runId: string;
  costUsd: number;
  dropped: number;
  draft: ArtifactDraft;
}

type Row = Record<string, unknown>;

const METHOD_LABELS: Record<string, string> = {
  interview: 'interviews',
  survey: 'surveys',
  usability_test: 'usability tests',
  observation: 'observation',
  diary: 'diary studies',
  desk_research: 'desk research',
};

export const isDraftArtifactType = (t: unknown): t is DraftArtifactType =>
  typeof t === 'string' && (DRAFT_ARTIFACT_TYPES as readonly string[]).includes(t);

export async function runArtifactDraft(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; type: DraftArtifactType; onStep?: OnStep },
): Promise<ArtifactDraftResult> {
  const step = stepper(args.onStep);
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, name, workspace_id, status')
    .eq('id', args.projectId)
    .maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new AIRunError('invalid_input', 'Project not found.');
  if (project.status === 'archived')
    throw new AIRunError('invalid_input', 'This project is archived.');
  const needsOpportunities = args.type === 'opportunity_map';

  const { settings, input } = await step(
    'access',
    'Collecting your accepted insights and opportunities',
    async () => {
      const [settings, eligible, insights, opportunities, studies, sources, participants] =
        await Promise.all([
          loadAISettings(supabase, project.workspace_id as string),
          loadEligibleEvidence(supabase, args.projectId),
          select(
            supabase
              .from('insights')
              .select(
                'id, statement, insight_themes(themes(name)), evidence_links(evidence_id, stance, validation_status)',
              )
              .eq('project_id', args.projectId)
              .eq('validation_status', 'accepted')
              .order('created_at')
              .limit(60),
          ),
          select(
            supabase
              .from('opportunities')
              .select('id, title, priority, opportunity_insights(insight_id)')
              .eq('project_id', args.projectId)
              .eq('validation_status', 'accepted')
              .order('created_at')
              .limit(60),
          ),
          select(supabase.from('studies').select('goal, methods').eq('project_id', args.projectId)),
          count(
            supabase
              .from('research_sources')
              .select('id', { count: 'exact', head: true })
              .eq('project_id', args.projectId),
          ),
          count(
            supabase
              .from('participants')
              .select('id', { count: 'exact', head: true })
              .eq('project_id', args.projectId)
              .neq('consent_status', 'withdrawn'),
          ),
        ]);
      if (needsOpportunities ? opportunities.length === 0 : insights.length === 0) {
        throw new AIRunError(
          'invalid_input',
          needsOpportunities
            ? 'Accept an opportunity first. An opportunity map is drafted from accepted opportunities.'
            : 'Accept an insight first. Artifacts are drafted from accepted insights.',
        );
      }
      const accepted = new Map(
        eligible.filter((e) => e.validationStatus === 'accepted').map((e) => [e.evidenceId, e]),
      );
      const picked: DraftArtifactInput['insights'] = insights.map((i) => ({
        id: i['id'] as string,
        statement: i['statement'] as string,
        themes: ((i['insight_themes'] as Row[] | null) ?? [])
          .map((t) => (t['themes'] as Row | null)?.['name'] as string | undefined)
          .filter((n): n is string => !!n),
        evidenceIds: [
          ...new Set(
            ((i['evidence_links'] as Row[] | null) ?? [])
              .filter((l) => l['stance'] === 'supports' && l['validation_status'] === 'accepted')
              .map((l) => l['evidence_id'] as string)
              .filter((id) => accepted.has(id)),
          ),
        ],
      }));
      const evidence = [...new Set(picked.flatMap((i) => i.evidenceIds))]
        .slice(0, 300)
        .map((id) => accepted.get(id)!);
      const kept = new Set(evidence.map((e) => e.evidenceId));
      for (const i of picked) i.evidenceIds = i.evidenceIds.filter((id) => kept.has(id));
      const input: DraftArtifactInput = {
        type: args.type,
        projectName: project.name as string,
        studyGoals: studies
          .map((s) => (s['goal'] as string | null)?.trim())
          .filter((g): g is string => !!g)
          .slice(0, 20),
        methods: [
          ...new Set(
            studies.flatMap((s) =>
              ((s['methods'] as string[] | null) ?? [])
                .filter((m) => m !== 'other')
                .map((m) => METHOD_LABELS[m] ?? m.replace(/_/g, ' ')),
            ),
          ),
        ].slice(0, 20),
        sources,
        participants,
        insights: picked,
        opportunities: opportunities.map((o) => ({
          id: o['id'] as string,
          title: o['title'] as string,
          priority: (o['priority'] as 'now' | 'next' | 'later' | null) ?? null,
          insightIds: ((o['opportunity_insights'] as Row[] | null) ?? []).map(
            (l) => l['insight_id'] as string,
          ),
        })),
        evidence: evidence.map((e) => ({
          id: e.evidenceId,
          participant: e.participantLabel,
          text: e.content,
        })),
      };
      return { settings, input };
    },
    ({ input }) =>
      `${input.insights.length} accepted ${input.insights.length === 1 ? 'insight' : 'insights'} and ${input.opportunities.length} ${input.opportunities.length === 1 ? 'opportunity' : 'opportunities'}.`,
  );

  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Drafting it with Resigna Basic'
      : `Drafting it with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: draftArtifactV1,
        input,
        provider,
      }),
    (run) => `Drafted “${run.output.name}”.`,
  );

  let dropped = 0;
  const draft = await step(
    'check',
    'Checking every line rests on your research',
    async (): Promise<ArtifactDraft> => {
      const o = run.output;
      const sections = new Set(DRAFT_SECTIONS[args.type]);
      const stages =
        args.type === 'journey_map' || args.type === 'opportunity_map'
          ? o.stages
              .slice(0, 8)
              .map((name) => ({ id: crypto.randomUUID().slice(0, 8), name: name.trim() }))
          : [];
      const lines = o.lines.flatMap((l): ArtifactDraftLine[] => {
        const insightIds = lineInsightIds(l, input);
        const opportunityIds = lineOpportunityIds(l, input);
        const evidenceIds = lineQuoteIds(l, input);
        const cited = insightIds.length + opportunityIds.length + evidenceIds.length > 0;
        const ok =
          sections.has(l.section) &&
          (CONTEXT_SECTIONS.has(l.section) ? !!l.text.trim() : cited) &&
          (l.section !== 'quotes' || evidenceIds.length > 0);
        if (!ok) {
          dropped++;
          return [];
        }
        const stage = l.stage ? stages[l.stage - 1]?.id : undefined;
        return [
          {
            section: l.section,
            text: l.section === 'quotes' ? '' : l.text.trim(),
            insightIds,
            opportunityIds,
            evidenceIds,
            ...(stage ? { stage } : {}),
          },
        ];
      });
      const people = [...new Set(input.evidence.map((e) => e.participant).filter(Boolean))];
      return {
        type: args.type,
        name: o.name.trim(),
        summary: o.summary.trim(),
        basedOn: people.length ? people.join(', ') : '',
        stages,
        lines,
      };
    },
    (d) =>
      `${d.lines.length} ${d.lines.length === 1 ? 'line' : 'lines'}, each citing your research${dropped ? `; ${dropped} without a citation ${dropped === 1 ? 'was' : 'were'} left out` : ''}. Review the draft below; nothing is saved until you save it.`,
  );

  return { runId: run.runId, costUsd: run.usage.costUsd, dropped, draft };
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

async function count(
  query: PromiseLike<{ count: number | null; error: { message: string } | null }>,
) {
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}
