import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { cleanList } from '@/modules/brief/domain/brief.domain';
import { emptyGuide, normalizeGuide } from '../domain/guide';
import type { Guide, GuideOrigin, PlanDraft, PlanMethod, StudyPlan } from '../types/planner.types';

type Row = Record<string, unknown>;

function mapRow(r: Row): StudyPlan {
  const guide = (r.guide as Guide | null) ?? emptyGuide();
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    studyId: r.study_id as string,
    method: r.method as PlanMethod,
    participantGroups: (r.participant_groups as string[] | null) ?? [],
    sampleSize: (r.sample_size as number | null) ?? null,
    marginPct: (r.margin_pct as number | null) ?? 10,
    sessionMinutes: (r.session_minutes as number | null) ?? 45,
    sessionsPerWeek: (r.sessions_per_week as number | null) ?? 5,
    recruitDays: (r.recruit_days as number | null) ?? 7,
    analysisDays: (r.analysis_days as number | null) ?? 5,
    guide: { sections: Array.isArray(guide.sections) ? guide.sections : [] },
    guideOrigin: (r.guide_origin as GuideOrigin | null) ?? null,
    guideEngine: (r.guide_engine as string | null) ?? null,
    guideUpdatedAt: (r.guide_updated_at as string | null) ?? null,
    updatedAt: r.updated_at as string,
  };
}

const fail = (error: { message: string }) =>
  new AppError({ code: ErrorCode.PROJECT_NOT_FOUND, message: error.message, cause: error });

export class SupabasePlanRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /** The study's plan, or null when it has none yet. */
  async get(studyId: string): Promise<StudyPlan | null> {
    const { data, error } = await this.supabase
      .from('study_plans')
      .select('*')
      .eq('study_id', studyId)
      .maybeSingle();
    if (error) throw fail(error);
    return data ? mapRow(data as Row) : null;
  }

  /** Creates or replaces the study's plan. */
  async save(
    projectId: string,
    studyId: string,
    userId: string,
    draft: PlanDraft,
  ): Promise<StudyPlan> {
    const guide = normalizeGuide(draft.guide);
    const { data, error } = await this.supabase
      .from('study_plans')
      .upsert(
        {
          project_id: projectId,
          study_id: studyId,
          method: draft.method,
          participant_groups: cleanList(draft.participantGroups, 10),
          sample_size: draft.sampleSize,
          margin_pct: draft.marginPct,
          session_minutes: draft.sessionMinutes,
          sessions_per_week: draft.sessionsPerWeek,
          recruit_days: draft.recruitDays,
          analysis_days: draft.analysisDays,
          guide,
          guide_origin: guide.sections.length ? draft.guideOrigin : null,
          guide_engine: guide.sections.length ? draft.guideEngine : null,
          guide_updated_at: draft.guideUpdatedAt,
          created_by: userId,
          updated_by: userId,
        },
        { onConflict: 'study_id' },
      )
      .select('*')
      .single();
    if (error) throw fail(error);
    return mapRow(data as Row);
  }
}

export function defaultPlan(methods: readonly string[]): PlanDraft {
  const method: PlanMethod = methods.includes('survey')
    ? 'survey'
    : methods.includes('usability_test')
      ? 'usability_test'
      : 'interview';
  return {
    method,
    participantGroups: [],
    sampleSize: null,
    marginPct: 10,
    sessionMinutes: method === 'survey' ? 10 : method === 'usability_test' ? 30 : 45,
    sessionsPerWeek: 5,
    recruitDays: 7,
    analysisDays: 5,
    guide: emptyGuide(),
    guideOrigin: null,
    guideEngine: null,
    guideUpdatedAt: null,
  };
}

export function planToDraft(p: StudyPlan): PlanDraft {
  const { id: _i, projectId: _p, studyId: _s, updatedAt: _u, ...draft } = p;
  void _i;
  void _p;
  void _s;
  void _u;
  return draft;
}
