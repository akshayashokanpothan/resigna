import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { cleanList, emptyBrief } from '../domain/brief.domain';
import { briefDraftSchema } from '../schemas/brief.schema';
import type {
  BriefDraft,
  BriefMethod,
  GoalType,
  Hypothesis,
  ProjectBrief,
} from '../types/brief.types';

type Row = Record<string, unknown>;

function mapRow(r: Row): ProjectBrief {
  return {
    projectId: r.project_id as string,
    researchQuestions: (r.research_questions as string[] | null) ?? [],
    decision: (r.decision as string | null) ?? '',
    decisionOwner: (r.decision_owner as string | null) ?? '',
    goalType: (r.goal_type as GoalType | null) ?? null,
    goal: (r.goal as string | null) ?? '',
    methods: ((r.methods as string[] | null) ?? []) as BriefMethod[],
    participantGroups: (r.participant_groups as string[] | null) ?? [],
    timing: (r.timing as string | null) ?? '',
    hypotheses: (r.hypotheses as Hypothesis[] | null) ?? [],
    offLimits: (r.off_limits as string[] | null) ?? [],
    background: (r.background as string | null) ?? '',
    updatedAt: (r.updated_at as string | null) ?? null,
  };
}

export class SupabaseBriefRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /** The brief, or null when the project has none yet. */
  async get(projectId: string): Promise<ProjectBrief | null> {
    const { data, error } = await this.supabase
      .from('project_briefs')
      .select('*')
      .eq('project_id', projectId)
      .maybeSingle();
    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_NOT_FOUND,
        message: error.message,
        cause: error,
      });
    }
    return data ? mapRow(data as Row) : null;
  }

  /** Creates or replaces the project's brief. */
  async save(projectId: string, userId: string, draft: BriefDraft): Promise<ProjectBrief> {
    const v = briefDraftSchema.parse({
      ...draft,
      researchQuestions: cleanList(draft.researchQuestions, 10),
      participantGroups: cleanList(draft.participantGroups, 10),
      offLimits: cleanList(draft.offLimits, 20),
    });
    const { data, error } = await this.supabase
      .from('project_briefs')
      .upsert(
        {
          project_id: projectId,
          research_questions: v.researchQuestions,
          decision: v.decision || null,
          decision_owner: v.decisionOwner || null,
          goal_type: v.goalType,
          goal: v.goal || null,
          methods: v.methods,
          participant_groups: v.participantGroups,
          timing: v.timing || null,
          hypotheses: v.hypotheses,
          off_limits: v.offLimits,
          background: v.background || null,
          created_by: userId,
          updated_by: userId,
        },
        { onConflict: 'project_id' },
      )
      .select('*')
      .single();
    if (error) {
      throw new AppError({
        code: ErrorCode.PROJECT_NOT_FOUND,
        message: error.message,
        cause: error,
      });
    }
    return mapRow(data as Row);
  }
}

export function briefToDraft(b: ProjectBrief | null | undefined): BriefDraft {
  if (!b) return emptyBrief();
  const { projectId: _p, updatedAt: _u, ...draft } = b;
  void _p;
  void _u;
  return draft;
}
