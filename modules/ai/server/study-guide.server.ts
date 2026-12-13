import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { applyOffLimits, newId, normalizeGuide } from '@/modules/planner/domain/guide';
import type { Guide, PlanMethod, StudyGuideResult } from '@/modules/planner/types/planner.types';
import { getAIProvider } from '../providers';
import { loadAISettings } from '../repositories/ai.repository';
import {
  draftStudyGuideV1,
  MIN_GUIDE_SECTIONS,
  type DraftStudyGuideInput,
} from '../tasks/draft-study-guide.v1';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { stepper, type OnStep } from './suggestions.server';

/**
 * An interview guide, test script or survey for a study (roadmap Phase 9a).
 * It reads the study's goal and questions and, unless the study stands on its
 * own, the project brief. It never reads participant evidence. Topics the
 * brief marks off limits are left out of what comes back, whatever the engine
 * wrote. Nothing is saved: the researcher reviews the draft and applies it.
 */

type Row = Record<string, unknown>;

export const isPlanMethod = (m: unknown): m is PlanMethod =>
  m === 'interview' || m === 'survey' || m === 'usability_test';

export async function runStudyGuide(
  supabase: SupabaseClient,
  args: {
    studyId: string;
    userId: string;
    method: PlanMethod;
    participantGroups: string[];
    sessionMinutes: number;
    onStep?: OnStep;
  },
): Promise<StudyGuideResult> {
  const step = stepper(args.onStep);

  const { projectId, workspaceId, input } = await step(
    'access',
    'Reading your study and brief',
    async () => {
      const { data: study, error } = await supabase
        .from('studies')
        .select('id, project_id, title, goal, research_questions, brief_mode')
        .eq('id', args.studyId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!study) throw new AIRunError('invalid_input', 'Study not found.');
      const row = study as Row;
      const projectId = row['project_id'] as string;
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('workspace_id, status')
        .eq('id', projectId)
        .is('deleted_at', null)
        .maybeSingle();
      if (projectError) throw new Error(projectError.message);
      if (!project) throw new AIRunError('invalid_input', 'Project not found.');
      if ((project as Row)['status'] === 'archived')
        throw new AIRunError('invalid_input', 'This project is archived.');
      const { data: briefRow, error: briefError } = await supabase
        .from('project_briefs')
        .select('research_questions, hypotheses, off_limits, background')
        .eq('project_id', projectId)
        .maybeSingle();
      if (briefError) throw new Error(briefError.message);
      const brief = (briefRow as Row | null) ?? null;
      // Off-limits topics apply either way; the rest of the brief only when the study uses it.
      const inherit = row['brief_mode'] !== 'own';
      const own = ((row['research_questions'] as string[] | null) ?? []).filter(Boolean);
      const fromBrief = inherit ? ((brief?.['research_questions'] as string[] | null) ?? []) : [];
      const input: DraftStudyGuideInput = {
        method: args.method,
        studyTitle: row['title'] as string,
        goal: (row['goal'] as string | null) ?? null,
        researchQuestions: (own.length ? own : fromBrief).slice(0, 10),
        hypotheses: inherit
          ? ((brief?.['hypotheses'] as { text: string }[] | null) ?? [])
              .map((h) => h.text)
              .filter(Boolean)
              .slice(0, 20)
          : [],
        participantGroups: args.participantGroups.slice(0, 10),
        offLimits: ((brief?.['off_limits'] as string[] | null) ?? []).slice(0, 20),
        background: inherit ? ((brief?.['background'] as string | null) ?? null) : null,
        sessionMinutes: args.sessionMinutes,
      };
      return { projectId, workspaceId: (project as Row)['workspace_id'] as string, input };
    },
    ({ input }) =>
      `${input.researchQuestions.length} research ${input.researchQuestions.length === 1 ? 'question' : 'questions'}, ${input.hypotheses.length} ${input.hypotheses.length === 1 ? 'hypothesis' : 'hypotheses'}.`,
  );

  const settings = await loadAISettings(supabase, workspaceId);
  const provider = getAIProvider(settings);
  const run = await step(
    'write',
    provider.id === 'resigna-basic'
      ? 'Writing it with Resigna Basic'
      : `Writing it with ${provider.name}`,
    () =>
      runAITask(supabase, {
        projectId,
        userId: args.userId,
        task: draftStudyGuideV1,
        input,
        provider,
      }),
    (r) => `${r.output.sections.length} sections.`,
  );

  let removed = 0;
  const guide = await step(
    'check',
    'Checking nothing touches an off-limits topic',
    async () => {
      const rqs = input.researchQuestions.map((r) => r.replace(/\s+/g, ' ').trim());
      const raw: Guide = {
        sections: run.output.sections.map((s) => ({
          id: newId(),
          title: s.title,
          minutes: s.minutes,
          questions: s.questions.map((q) => ({
            id: newId(),
            text: q.text,
            kind: q.kind,
            probes: q.probes,
            options: q.options,
            forQuestion: q.researchQuestion ? (rqs[q.researchQuestion - 1] ?? null) : null,
          })),
        })),
      };
      const checked = applyOffLimits(normalizeGuide(raw), input.offLimits);
      removed = checked.removed;
      // A reply that is still thin after the engine's second look is not worth applying.
      if (checked.guide.sections.length === 0)
        throw new AIRunError('invalid_output', 'The draft had too little left in it.');
      if (run.output.sections.length < MIN_GUIDE_SECTIONS && provider.id !== 'resigna-basic')
        throw new AIRunError('invalid_output', 'The draft was too short to use.');
      return checked.guide;
    },
    (g) =>
      removed > 0
        ? `${removed} ${removed === 1 ? 'question' : 'questions'} left out for touching an off-limits topic. Review the draft; nothing is saved until you apply it.`
        : `${g.sections.length} sections ready. Review the draft; nothing is saved until you apply it.`,
  );

  return {
    runId: run.runId,
    costUsd: run.usage.costUsd,
    engine: provider.name,
    origin: provider.id === 'resigna-basic' ? 'basic' : 'ai',
    removed,
    guide,
  };
}
