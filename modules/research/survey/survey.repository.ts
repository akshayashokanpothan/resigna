import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import type { BuiltEvidence, BuiltQuestion, BuiltResponse, Consent } from './survey.domain';

type Row = Record<string, unknown>;

function fail(code: ErrorCode, error: PostgrestError | Error | { message: string }): never {
  throw new AppError({ code, message: error.message, cause: error });
}

export interface SurveyQuestion {
  ordinal: number;
  question: string;
  kind: 'open' | 'choice' | 'scale' | 'date';
}
export interface SurveyResponse {
  row: number;
  code: string;
  answers: Record<string, string>;
}
export interface SurveyData {
  questions: SurveyQuestion[];
  responses: SurveyResponse[];
}

/** Survey import and the Responses view, through Supabase (RLS scopes everything). */
export class SupabaseSurveyRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /** One atomic import (migration 0037). Returns the new source's id. */
  async importSurvey(input: {
    projectId: string;
    studyId: string;
    title: string;
    consent: Consent;
    contentText: string;
    questions: BuiltQuestion[];
    responses: BuiltResponse[];
    evidence: BuiltEvidence[];
  }): Promise<string> {
    const { data, error } = await this.supabase.rpc('import_survey', {
      p_project_id: input.projectId,
      p_study_id: input.studyId,
      p_title: input.title,
      p_consent: input.consent,
      p_content_text: input.contentText,
      p_questions: input.questions,
      p_responses: input.responses,
      p_evidence: input.evidence,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return data as string;
  }

  async get(sourceId: string): Promise<SurveyData> {
    const questions = await this.supabase
      .from('survey_questions')
      .select('ordinal, question, kind')
      .eq('source_id', sourceId)
      .order('ordinal');
    if (questions.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, questions.error);

    // The API returns at most 1,000 rows at a time.
    const responses: SurveyResponse[] = [];
    for (let from = 0; ; from += 1000) {
      const page = await this.supabase
        .from('survey_responses')
        .select('row_number, respondent_code, answers')
        .eq('source_id', sourceId)
        .order('row_number')
        .range(from, from + 999);
      if (page.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, page.error);
      const rows = (page.data ?? []) as Row[];
      responses.push(
        ...rows.map((r) => ({
          row: r.row_number as number,
          code: r.respondent_code as string,
          answers: (r.answers as Record<string, string>) ?? {},
        })),
      );
      if (rows.length < 1000) break;
    }
    return {
      questions: ((questions.data ?? []) as Row[]).map((q) => ({
        ordinal: q.ordinal as number,
        question: q.question as string,
        kind: q.kind as SurveyQuestion['kind'],
      })),
      responses,
    };
  }
}
