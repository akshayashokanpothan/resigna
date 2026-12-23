import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import { loadAISettings, loadEligibleEvidence } from '../repositories/ai.repository';
import {
  draftPersonaV1,
  personaInsightIds,
  personaQuoteIds,
  type DraftPersonaInput,
} from '../tasks/draft-persona.v1';
import type { EligibleEvidence } from '../types';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * A persona draft for a project (roadmap Phase 6b). Sends the accepted
 * insights, the accepted quotes behind them that AI may read (consent
 * filtered), and the codes and attributes of the people those quotes come
 * from. Returns the draft with every line's citations resolved to ids.
 * Nothing is saved here: the researcher reviews the draft and saves it.
 */

export interface PersonaDraftLine {
  text: string;
  insightIds: string[];
  evidenceIds: string[];
}

export interface PersonaDraft {
  name: string;
  summary: string;
  basedOn: string;
  goals: PersonaDraftLine[];
  needs: PersonaDraftLine[];
  painPoints: PersonaDraftLine[];
  behaviours: PersonaDraftLine[];
  quotes: string[];
}

export interface PersonaDraftResult {
  runId: string;
  costUsd: number;
  /** Lines dropped because they cited no insight that was sent. */
  dropped: number;
  draft: PersonaDraft;
}

type Row = Record<string, unknown>;

const MAX_INSIGHTS = 60;
const MAX_EVIDENCE = 300;
const LINE_SECTIONS = ['goals', 'needs', 'painPoints', 'behaviours'] as const;

export async function runPersonaDraft(
  supabase: SupabaseClient,
  args: { projectId: string; userId: string; onStep?: OnStep },
): Promise<PersonaDraftResult> {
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
    'Collecting your accepted insights and the quotes behind them',
    async () => {
      const [settings, eligible, insights, participants] = await Promise.all([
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
            .limit(MAX_INSIGHTS),
        ),
        select(
          supabase
            .from('participants')
            .select('id, label, attributes')
            .eq('project_id', args.projectId)
            .neq('consent_status', 'withdrawn'),
        ),
      ]);
      if (insights.length === 0) {
        throw new AIRunError(
          'invalid_input',
          'Accept an insight first. Personas are drafted from accepted insights.',
        );
      }
      const accepted = new Map(
        eligible.filter((e) => e.validationStatus === 'accepted').map((e) => [e.evidenceId, e]),
      );
      const picked: DraftPersonaInput['insights'] = insights.map((i) => ({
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
        ].sort((a, b) => inReadingOrder(accepted.get(a)!, accepted.get(b)!)),
      }));
      const evidence = [...new Set(picked.flatMap((i) => i.evidenceIds))]
        .slice(0, MAX_EVIDENCE)
        .map((id) => accepted.get(id)!);
      const kept = new Set(evidence.map((e) => e.evidenceId));
      for (const i of picked) i.evidenceIds = i.evidenceIds.filter((id) => kept.has(id));
      const people = new Set(evidence.map((e) => e.participantId).filter(Boolean));
      const input: DraftPersonaInput = {
        participants: participants
          .filter((p) => people.has(p['id'] as string))
          .map((p) => ({
            label: p['label'] as string,
            attributes: Object.fromEntries(
              Object.entries((p['attributes'] as Record<string, unknown> | null) ?? {})
                .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
                .map(([k, v]) => [k, String(v)]),
            ),
          })),
        insights: picked,
        evidence: evidence.map((e) => ({
          id: e.evidenceId,
          participant: e.participantLabel,
          text: e.content,
        })),
      };
      return { settings, input };
    },
    ({ input }) =>
      `${input.insights.length} accepted ${input.insights.length === 1 ? 'insight' : 'insights'} and ${input.evidence.length} ${input.evidence.length === 1 ? 'quote' : 'quotes'}.`,
  );

  const provider = getAIProvider(settings);
  const run = await step(
    'read',
    provider.id === 'resigna-basic'
      ? 'Sorting insights into goals, needs, pain points and behaviours with Resigna Basic'
      : `Drafting the persona with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId: args.projectId,
        userId: args.userId,
        task: draftPersonaV1,
        input,
        provider,
      }),
    (run) => `Drafted “${run.output.name}”.`,
  );

  let dropped = 0;
  const draft = await step(
    'check',
    'Checking every line rests on an insight',
    async (): Promise<PersonaDraft> => {
      const o = run.output;
      const lines = (section: (typeof LINE_SECTIONS)[number]) =>
        o[section].flatMap((l) => {
          const insightIds = personaInsightIds(l, input);
          if (insightIds.length === 0) {
            dropped++;
            return [];
          }
          return [
            { text: l.text.trim(), insightIds, evidenceIds: personaQuoteIds(l.quotes, input) },
          ];
        });
      return {
        name: o.name.trim(),
        summary: o.summary.trim(),
        basedOn: o.basedOn.trim(),
        goals: lines('goals'),
        needs: lines('needs'),
        painPoints: lines('painPoints'),
        behaviours: lines('behaviours'),
        quotes: personaQuoteIds(
          o.quotes.map((q) => q.quote),
          input,
        ),
      };
    },
    (d) => {
      const n = LINE_SECTIONS.reduce((sum, s) => sum + d[s].length, 0);
      return `${n} ${n === 1 ? 'line cites' : 'lines cite'} your insights${dropped ? `; ${dropped} without one ${dropped === 1 ? 'was' : 'were'} left out` : ''}. Review the draft below; nothing is saved until you save it.`;
    },
  );

  return { runId: run.runId, costUsd: run.usage.costUsd, dropped, draft };
}

/** Links come back in no fixed order; quotes follow their interview, so a draft is repeatable. */
function inReadingOrder(a: EligibleEvidence, b: EligibleEvidence): number {
  return (
    a.sourceId.localeCompare(b.sourceId) ||
    (a.startOffset ?? Infinity) - (b.startOffset ?? Infinity) ||
    a.evidenceId.localeCompare(b.evidenceId)
  );
}

async function select(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}
