import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider } from '../providers';
import { loadAISettings, loadEligibleEvidence } from '../repositories/ai.repository';
import {
  MIN_SENTENCES,
  retrieve,
  sufficiency,
  validateSentences,
  type AskEvidence,
  type CitedSentence,
  type Retrieved,
} from '../ask/ask.domain';
import {
  answerEvidenceId,
  answerQuestionV1,
  type AnswerQuestionInput,
} from '../tasks/answer-question.v1';
import type { AskCitation, AskResult, AskScope } from '../ask/ask.types';
import { AIRunError } from './pipeline';

export type { AskCitation, AskResult, AskScope };
import { runAITask } from './run-task.server';

/**
 * Ask your research. Reads accepted quotes only through ai_eligible_evidence()
 * (the consent filter), picks the ones that match the question, and checks
 * there is enough evidence before anything else happens. Resigna Basic shows
 * the cited quotes grouped by source. Motif writes a few sentences, each
 * citing quote ids; every id is checked against what was sent, quote text is
 * always joined from the database, and counts are worked out here.
 */

type Row = Record<string, unknown>;

const BASIC = 'Resigna Basic';
const MOTIF = 'Motif';
const MAX_PROJECTS = 25;

function groupBySource(items: Retrieved[]) {
  const groups = new Map<string, AskResult['groups'][number]>();
  for (const e of items) {
    const g = groups.get(e.sourceId);
    if (g) g.quoteIds.push(e.id);
    else
      groups.set(e.sourceId, {
        sourceId: e.sourceId,
        sourceTitle: e.sourceTitle,
        projectId: e.projectId,
        quoteIds: [e.id],
      });
  }
  return [...groups.values()];
}

export async function runAsk(
  supabase: SupabaseClient,
  args: {
    userId: string;
    workspaceId: string;
    scope: AskScope;
    projectId: string | null;
    studyId: string | null;
    question: string;
    threadId: string | null;
  },
): Promise<AskResult> {
  const question = args.question.trim();
  if (!question) throw new AIRunError('invalid_input', 'Ask a question first.');
  if (question.length > 1000)
    throw new AIRunError('invalid_input', 'Keep the question under 1000 characters.');

  const settings = await loadAISettings(supabase, args.workspaceId);
  const provider = getAIProvider(settings);
  const useModel = !provider.free && settings.aiEnabled;
  let notice: string | null =
    !provider.free && !settings.aiEnabled
      ? 'AI is turned off for this workspace, so these are cited quotes, not a written answer.'
      : null;

  if (args.scope === 'workspace' && provider.free) {
    throw new AIRunError(
      'plan_required',
      'Asking across your whole workspace is an Atlas feature.',
    );
  }

  // Which projects to read. RLS limits this to the caller's projects.
  let q = supabase
    .from('projects')
    .select('id, workspace_id')
    .eq('workspace_id', args.workspaceId)
    .is('deleted_at', null);
  if (args.scope !== 'workspace') {
    if (!args.projectId) throw new AIRunError('invalid_input', 'Choose a project to ask about.');
    q = q.eq('id', args.projectId);
  }
  const { data: projectRows, error: projectError } = await q.limit(MAX_PROJECTS);
  if (projectError) throw new Error(projectError.message);
  const projectIds = ((projectRows ?? []) as Row[]).map((p) => p['id'] as string);
  if (!projectIds.length) throw new AIRunError('invalid_input', 'Project not found.');

  // Consent first: only evidence from ai_eligible_evidence(), accepted quotes only.
  const eligible = (
    await Promise.all(
      projectIds.map(async (projectId) =>
        (
          await loadEligibleEvidence(
            supabase,
            projectId,
            args.scope === 'study' ? args.studyId : null,
          )
        )
          .filter((e) => e.validationStatus === 'accepted')
          .map((e) => ({ projectId, e })),
      ),
    )
  ).flat();

  const sourceIds = [...new Set(eligible.map((x) => x.e.sourceId))];
  const titles = new Map<string, string>();
  for (let i = 0; i < sourceIds.length; i += 200) {
    const { data, error } = await supabase
      .from('research_sources')
      .select('id, title')
      .in('id', sourceIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as Row[]) titles.set(r['id'] as string, r['title'] as string);
  }
  const evidence: AskEvidence[] = eligible.map(({ projectId, e }) => ({
    id: e.evidenceId,
    projectId,
    sourceId: e.sourceId,
    sourceTitle: titles.get(e.sourceId) ?? 'Source',
    participant: e.participantLabel,
    text: e.content,
  }));
  const byId = new Map(evidence.map((e) => [e.id, e]));

  const retrieval = retrieve(question, evidence);
  const gate = sufficiency(retrieval.relevant, retrieval);

  const citation = (e: AskEvidence): AskCitation => ({
    id: e.id,
    projectId: e.projectId,
    sourceId: e.sourceId,
    sourceTitle: e.sourceTitle,
    participant: e.participant,
    text: e.text,
  });
  const base = {
    question,
    scope: args.scope,
    engine: useModel ? MOTIF : BASIC,
    notice,
  };

  let result: Omit<AskResult, 'threadId' | 'messageId'>;
  let aiRunId: string | null = null;
  let retrievedIds = retrieval.relevant.map((e) => e.id);

  if (!gate.enough) {
    const closest = retrieval.relevant.length ? retrieval.relevant : retrieval.closest;
    retrievedIds = closest.map((e) => e.id);
    result = {
      ...base,
      verdict: 'insufficient',
      sentences: null,
      groups: [],
      citations: Object.fromEntries(closest.map((e) => [e.id, citation(e)])),
      counts: { quotes: gate.quotes, sources: gate.sources },
      closest: closest.map((e) => e.id),
      hint: gate.hint,
    };
  } else {
    let sentences: CitedSentence[] | null = null;
    if (useModel) {
      const input: AnswerQuestionInput = {
        question,
        evidence: retrieval.relevant.map((e) => ({
          id: e.id,
          sourceId: e.sourceId,
          participant: e.participant,
          text: e.text,
        })),
      };
      try {
        // The run is recorded on the first project that has retrieved quotes.
        const runProject = retrieval.relevant[0]!.projectId;
        const run = await runAITask(supabase, {
          projectId: runProject,
          userId: args.userId,
          task: answerQuestionV1,
          input,
          provider,
          alsoEligibleProjectIds: projectIds.filter((id) => id !== runProject),
        });
        aiRunId = run.runId;
        const checked = validateSentences(run.output.sentences, (r) => answerEvidenceId(input, r));
        if (checked.kept.length >= MIN_SENTENCES) sentences = checked.kept;
        else
          notice =
            'The written answer could not be checked against your quotes, so these are cited quotes only.';
      } catch (error) {
        if (!(error instanceof AIRunError)) throw error;
        if (error.runId) aiRunId = error.runId;
        notice =
          error.code === 'cap_reached'
            ? 'This workspace has reached its AI limit for the month, so these are cited quotes, not a written answer.'
            : 'A written answer was not available just now, so these are cited quotes only.';
      }
    }
    const cited = sentences
      ? retrieval.relevant.filter((e) => sentences.some((s) => s.evidenceIds.includes(e.id)))
      : retrieval.relevant;
    result = {
      ...base,
      notice,
      engine: sentences ? MOTIF : BASIC,
      verdict: 'answered',
      sentences,
      groups: groupBySource(cited),
      citations: Object.fromEntries(retrieval.relevant.map((e) => [e.id, citation(e)])),
      counts: {
        quotes: retrieval.relevantTotal,
        sources: new Set(cited.map((e) => e.sourceId)).size,
      },
      closest: [],
      hint: null,
    };
  }
  // Every cited id must be an eligible quote we hold.
  for (const id of Object.keys(result.citations)) if (!byId.has(id)) delete result.citations[id];

  // Save the thread and message. Only ids and the model's sentences are stored, never quote text.
  // Saving is best effort: an answer is still shown if it cannot be saved (for example before
  // migration 0035 is applied), just without thumbs up/down.
  let threadId = args.threadId ?? '';
  let messageId = '';
  try {
    if (!args.threadId) {
      const { data, error } = await supabase
        .from('ask_threads')
        .insert({
          workspace_id: args.workspaceId,
          user_id: args.userId,
          scope: args.scope,
          project_id: args.scope === 'workspace' ? null : args.projectId,
          study_id: args.scope === 'study' ? args.studyId : null,
          title: question.slice(0, 200),
        })
        .select('id')
        .single();
      if (error) throw new Error(error.message);
      threadId = data.id as string;
    }
    const { data: message, error: messageError } = await supabase
      .from('ask_messages')
      .insert({
        thread_id: threadId,
        workspace_id: args.workspaceId,
        user_id: args.userId,
        question,
        verdict: result.verdict,
        answer: result.sentences ? { sentences: result.sentences, counts: result.counts } : null,
        retrieved_evidence_ids: retrievedIds,
        ai_run_id: aiRunId,
        engine: result.engine,
      })
      .select('id')
      .single();
    if (messageError) throw new Error(messageError.message);
    messageId = message.id as string;
  } catch (error) {
    console.error('[ask] could not save the question', error);
  }

  return { ...result, threadId, messageId };
}

/** Thumbs up or down on an answer, with an optional "wrong citation" flag. Only the owner can. */
export async function saveAskFeedback(
  supabase: SupabaseClient,
  args: { messageId: string; feedback: 'up' | 'down' | null; wrongCitation: boolean },
) {
  const { error } = await supabase
    .from('ask_messages')
    .update({
      feedback: args.feedback,
      feedback_wrong_citation: args.feedback ? args.wrongCitation : false,
    })
    .eq('id', args.messageId);
  if (error) throw new Error(error.message);
}
