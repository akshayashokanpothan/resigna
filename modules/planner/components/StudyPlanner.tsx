'use client';

import { useMemo, useState } from 'react';
import { CalendarCheck, ClipboardCopy, Sparkles, Users } from 'lucide-react';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { useBrief } from '@/modules/brief';
import { useCurrentUser } from '@/modules/auth';
import { useSaveStudy } from '@/modules/research/hooks/use-research';
import type { Study } from '@/modules/research/types/research.types';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { DateInput } from '@/shared/components/DateInput';
import { Field } from '@/shared/components/Field';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { toast } from '@/shared/utils/toast';
import { adviseSample, targetSample } from '../domain/sample-size';
import {
  applyOffLimits,
  buildBasicGuide,
  guideMinutes,
  guideQuestionCount,
  guideToMarkdown,
  surveyMinutes,
  uncoveredQuestions,
  type GuideInput,
} from '../domain/guide';
import { buildTimeline, shortDate } from '../domain/timeline';
import { guideRunKey, useDraftGuide, usePlan, useSavePlan } from '../hooks/use-plan';
import { defaultPlan, planToDraft } from '../repositories/supabase-plan.repository';
import type { Guide, PlanDraft, PlanMethod, StudyGuideResult } from '../types/planner.types';
import { GuideEditor } from './GuideEditor';

const METHOD_LABEL: Record<PlanMethod, string> = {
  interview: 'Interviews',
  survey: 'Survey',
  usability_test: 'Usability test',
};
const GUIDE_LABEL: Record<PlanMethod, string> = {
  interview: 'Interview guide',
  survey: 'Survey',
  usability_test: 'Test script',
};

function todayIso() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Plan a study: who to reach, how many, when, and the guide to run it with. */
export function StudyPlanner({
  projectId,
  study,
  readOnly = false,
}: {
  projectId: string;
  study: Study;
  readOnly?: boolean;
}) {
  const plan = usePlan(projectId, study.id);
  const brief = useBrief(projectId);
  if (plan.isLoading || brief.isLoading) return <Skeleton className="h-40 w-full rounded-card" />;
  // Remount on a fresh plan so the form starts from what is saved.
  return (
    <PlannerForm
      key={plan.data?.updatedAt ?? 'new'}
      projectId={projectId}
      study={study}
      readOnly={readOnly}
      initial={plan.data ? planToDraft(plan.data) : defaultPlan(study.methods)}
      saved={!!plan.data}
      briefGroups={brief.data?.participantGroups ?? []}
      briefTiming={brief.data?.timing ?? ''}
      guideContext={{
        hypotheses: study.useProjectBrief ? (brief.data?.hypotheses ?? []).map((h) => h.text) : [],
        offLimits: brief.data?.offLimits ?? [],
        background: study.useProjectBrief ? brief.data?.background || null : null,
        briefQuestions: study.useProjectBrief ? (brief.data?.researchQuestions ?? []) : [],
      }}
    />
  );
}

function PlannerForm({
  projectId,
  study,
  readOnly,
  initial,
  saved,
  briefGroups,
  briefTiming,
  guideContext,
}: {
  projectId: string;
  study: Study;
  readOnly: boolean;
  initial: PlanDraft;
  saved: boolean;
  briefGroups: string[];
  briefTiming: string;
  guideContext: {
    hypotheses: string[];
    offLimits: string[];
    background: string | null;
    briefQuestions: string[];
  };
}) {
  const { user } = useCurrentUser();
  const save = useSavePlan(projectId, study.id);
  const saveStudy = useSaveStudy(projectId);
  const draftGuide = useDraftGuide(study.id);
  const status = useAIStatus();
  const [draft, setDraft] = useState<PlanDraft>(initial);
  const [groupsText, setGroupsText] = useState(initial.participantGroups.join('\n'));
  const [start, setStart] = useState(study.startsOn ?? todayIso());
  const [pending, setPending] = useState<StudyGuideResult | null>(null);

  const patch = (p: Partial<PlanDraft>) => setDraft((d) => ({ ...d, ...p }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const survey = draft.method === 'survey';

  const advice = useMemo(
    () => adviseSample(draft.method, draft.participantGroups.length, draft.marginPct),
    [draft.method, draft.participantGroups.length, draft.marginPct],
  );
  const sample = targetSample(advice, draft.sampleSize);
  const timeline = useMemo(
    () =>
      buildTimeline({
        method: draft.method,
        start,
        sample,
        sessionsPerWeek: draft.sessionsPerWeek,
        recruitDays: draft.recruitDays,
        analysisDays: draft.analysisDays,
      }),
    [draft.method, start, sample, draft.sessionsPerWeek, draft.recruitDays, draft.analysisDays],
  );

  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const questions = study.researchQuestions.length
    ? study.researchQuestions
    : guideContext.briefQuestions;

  const guideInput = (): GuideInput => ({
    method: draft.method,
    studyTitle: study.title,
    goal: study.goal,
    researchQuestions: questions,
    hypotheses: guideContext.hypotheses,
    participantGroups: draft.participantGroups,
    offLimits: guideContext.offLimits,
    background: guideContext.background,
    sessionMinutes: draft.sessionMinutes,
  });

  const setGroups = (text: string) => {
    setGroupsText(text);
    patch({
      participantGroups: text
        .split('\n')
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 10),
    });
  };

  const useTemplate = () => {
    const { guide, removed } = buildBasicGuide(guideInput());
    setPending({
      runId: '',
      costUsd: 0,
      engine: 'Resigna Basic',
      origin: 'basic',
      removed,
      guide,
    });
  };

  const write = async () => {
    try {
      setPending(
        await draftGuide.mutateAsync({
          method: draft.method,
          participantGroups: draft.participantGroups,
          sessionMinutes: draft.sessionMinutes,
        }),
      );
    } catch {
      // The run card shows the error.
    }
  };

  const apply = () => {
    if (!pending) return;
    patch({
      guide: pending.guide,
      guideOrigin: pending.origin,
      guideEngine: pending.engine,
      guideUpdatedAt: new Date().toISOString(),
    });
    setPending(null);
  };

  const setGuide = (guide: Guide) =>
    patch({
      guide,
      guideOrigin: 'human',
      guideUpdatedAt: new Date().toISOString(),
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(guideToMarkdown(study.title, draft.method, draft.guide));
      toast.success('Copied as Markdown');
    } catch {
      toast.error('Could not copy. Select the text and copy it instead.');
    }
  };

  const useDates = async () => {
    if (!user) return;
    try {
      await saveStudy.mutateAsync({
        id: study.id,
        createdBy: user.id,
        input: {
          title: study.title,
          goal: study.goal,
          researchQuestions: study.researchQuestions,
          methods: study.methods,
          status: study.status,
          startsOn: timeline.recruitFrom,
          endsOn: timeline.analysisTo,
          aiIncludeLimitedConsent: study.aiIncludeLimitedConsent,
          aiIncludeSensitiveSources: study.aiIncludeSensitiveSources,
          aiIncludeResearcherNotes: study.aiIncludeResearcherNotes,
          useProjectBrief: study.useProjectBrief,
        },
      });
    } catch {
      // The mutation shows the error.
    }
  };

  const guideMin = survey ? surveyMinutes(draft.guide.sections) : guideMinutes(draft.guide);
  const uncovered = uncoveredQuestions(draft.guide, questions);
  const hasGuide = draft.guide.sections.length > 0;
  const { removed: offLimitsHits } = applyOffLimits(draft.guide, guideContext.offLimits);
  const writing = draftGuide.isPending;
  const engineName = status.data ? engine.name : 'Resigna';

  return (
    <section aria-labelledby="study-plan" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="study-plan" className="text-[13px] font-medium text-fg">
          Study plan
        </h2>
        {!readOnly && (
          <div className="flex items-center gap-2">
            {dirty && <span className="text-xs text-fg-secondary">Unsaved changes</span>}
            <Button
              size="sm"
              disabled={!dirty && saved}
              isLoading={save.isPending}
              loadingText="Saving…"
              onClick={() => save.mutate(draft)}
            >
              Save plan
            </Button>
          </div>
        )}
      </div>

      <fieldset
        disabled={readOnly}
        className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <legend className="sr-only">How to run it</legend>
        <Field label="Method" id="plan-method">
          <Select
            value={draft.method}
            onChange={(e) => {
              const method = e.target.value as PlanMethod;
              const guideless = draft.guide.sections.length === 0;
              patch({
                method,
                ...(guideless
                  ? {
                      sessionMinutes:
                        method === 'survey' ? 10 : method === 'usability_test' ? 30 : 45,
                    }
                  : {}),
              });
            }}
          >
            {(Object.keys(METHOD_LABEL) as PlanMethod[]).map((m) => (
              <option key={m} value={m}>
                {METHOD_LABEL[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={survey ? 'Time to complete (minutes)' : 'Session length (minutes)'}
          id="plan-minutes"
        >
          <Input
            type="number"
            min={5}
            max={240}
            value={draft.sessionMinutes}
            onChange={(e) =>
              patch({ sessionMinutes: Math.min(240, Math.max(5, Number(e.target.value) || 5)) })
            }
          />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="Who you will reach"
            id="plan-groups"
            optional
            helperText="One group per line, for example “Shoppers who abandoned checkout”. Each group gets its own sample."
          >
            <Textarea
              rows={3}
              value={groupsText}
              placeholder="Shoppers who abandoned checkout"
              onChange={(e) => setGroups(e.target.value)}
            />
          </Field>
          {!readOnly && briefGroups.length > 0 && draft.participantGroups.length === 0 && (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={Users}
              className="mt-1"
              onClick={() => setGroups(briefGroups.join('\n'))}
            >
              Use the {briefGroups.length} {briefGroups.length === 1 ? 'group' : 'groups'} from the
              project brief
            </Button>
          )}
        </div>
        {survey ? (
          <Field label="Margin of error you can accept" id="plan-margin">
            <Select
              value={draft.marginPct}
              onChange={(e) => patch({ marginPct: Number(e.target.value) })}
            >
              {[5, 7, 10, 15].map((m) => (
                <option key={m} value={m}>
                  ±{m}%
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Sessions per week" id="plan-pace">
            <Input
              type="number"
              min={1}
              max={50}
              value={draft.sessionsPerWeek}
              onChange={(e) =>
                patch({ sessionsPerWeek: Math.min(50, Math.max(1, Number(e.target.value) || 1)) })
              }
            />
          </Field>
        )}
        <Field label="Recruiting time (days)" id="plan-recruit">
          <Input
            type="number"
            min={0}
            max={90}
            value={draft.recruitDays}
            onChange={(e) =>
              patch({ recruitDays: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })
            }
          />
        </Field>
        <Field label="Time to analyse (working days)" id="plan-analysis">
          <Input
            type="number"
            min={0}
            max={90}
            value={draft.analysisDays}
            onChange={(e) =>
              patch({ analysisDays: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })
            }
          />
        </Field>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4"
          aria-label="Sample size"
        >
          <p className="type-label text-fg-secondary">How many people</p>
          <p className="flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-fg" data-testid="sample-recommended">
              {advice.recommended}
            </span>
            <span className="text-sm text-fg-secondary">
              {survey ? 'answers' : advice.groups > 1 ? 'people in total' : 'people'}
              {advice.invites ? `, invite about ${advice.invites}` : ''}
            </span>
          </p>
          <p className="type-body-sm text-fg-secondary">{advice.why}</p>
          <Field
            label="Your own target"
            id="plan-sample"
            optional
            helperText={`Leave empty to use ${advice.recommended}. Sensible range: ${advice.min} to ${advice.max}.`}
          >
            <Input
              type="number"
              min={1}
              max={5000}
              disabled={readOnly}
              value={draft.sampleSize ?? ''}
              placeholder={String(advice.recommended)}
              onChange={(e) =>
                patch({
                  sampleSize: e.target.value
                    ? Math.min(5000, Math.max(1, Number(e.target.value)))
                    : null,
                })
              }
            />
          </Field>
        </div>

        <div
          className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4"
          aria-label="Timeline"
        >
          <p className="type-label text-fg-secondary">Timeline</p>
          <Field label="Start" id="plan-start">
            <DateInput
              value={start}
              disabled={readOnly}
              onChange={(e) => e.target.value && setStart(e.target.value)}
            />
          </Field>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-fg-secondary">Recruit</dt>
            <dd className="text-fg">
              {shortDate(timeline.recruitFrom)} to {shortDate(timeline.fieldworkFrom)}
            </dd>
            <dt className="text-fg-secondary">{survey ? 'Survey open' : 'Fieldwork'}</dt>
            <dd className="text-fg" data-testid="timeline-fieldwork">
              {shortDate(timeline.fieldworkFrom)} to {shortDate(timeline.fieldworkTo)}
              <span className="text-fg-secondary"> ({timeline.fieldworkDays} working days)</span>
            </dd>
            <dt className="text-fg-secondary">Analysis done</dt>
            <dd className="text-fg">{shortDate(timeline.analysisTo)}</dd>
          </dl>
          {timeline.long && (
            <p className="type-caption text-fg-secondary">
              That is more than ten weeks of fieldwork. Consider two rounds, so early findings can
              shape the second.
            </p>
          )}
          {briefTiming && (
            <p className="type-caption text-fg-secondary">Brief timing: {briefTiming}</p>
          )}
          {!readOnly && (
            <div>
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={CalendarCheck}
                isLoading={saveStudy.isPending}
                loadingText="Updating…"
                onClick={useDates}
              >
                Use these dates for the study
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="type-label text-fg">{GUIDE_LABEL[draft.method]}</p>
            {hasGuide && draft.guideOrigin && (
              <Badge>
                {draft.guideOrigin === 'human'
                  ? 'Edited by you'
                  : `Written by ${draft.guideEngine ?? 'Resigna'}`}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasGuide && (
              <Button variant="ghost" size="sm" leadingIcon={ClipboardCopy} onClick={copy}>
                Copy as Markdown
              </Button>
            )}
            {!readOnly && (
              <Button
                size="sm"
                variant={hasGuide ? 'secondary' : 'primary'}
                leadingIcon={Sparkles}
                disabled={writing || !!pending || (aiOn && atCap)}
                isLoading={writing}
                loadingText="Writing…"
                onClick={aiOn ? write : useTemplate}
              >
                {aiOn
                  ? hasGuide
                    ? `Write again with ${engineName}`
                    : `Write with ${engineName}`
                  : hasGuide
                    ? 'Start again from a template'
                    : 'Start from a template'}
              </Button>
            )}
          </div>
        </div>
        <p className="type-body-sm text-fg-secondary">
          {aiOn
            ? 'Built from this study’s questions and your project brief. It never reads participant evidence. Review and edit everything before you use it.'
            : 'AI is off for this workspace, so this starts from a template built from this study’s questions and your project brief. Edit everything before you use it.'}
        </p>
        <AIRunSteps runKey={guideRunKey(study.id)} className="w-full" />

        {pending && (
          <Notification tone="info" title="Draft ready, not saved yet">
            <p>
              {pending.engine} wrote {pending.guide.sections.length} sections with{' '}
              {guideQuestionCount(pending.guide)} questions.
              {pending.removed > 0
                ? ` ${pending.removed} left out because they touch an off-limits topic.`
                : ''}
              {hasGuide ? ' Applying replaces the guide you have now.' : ''}
            </p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={apply}>
                Apply draft
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                Discard
              </Button>
            </div>
          </Notification>
        )}

        {hasGuide ? (
          <>
            <p className="type-caption text-fg-secondary" data-testid="guide-summary">
              {guideQuestionCount(draft.guide)} questions,{' '}
              {survey
                ? `about ${guideMin} min to answer`
                : `${guideMin} of ${draft.sessionMinutes} min planned`}
              {!survey && guideMin > draft.sessionMinutes ? ' (over the session length)' : ''}.
            </p>
            {uncovered.length > 0 && (
              <Notification tone="warning" title="Not covered yet">
                <p>
                  No question helps answer: {uncovered.map((u) => `“${u}”`).join(', ')}. Add a
                  question for each.
                </p>
              </Notification>
            )}
            {offLimitsHits > 0 && (
              <Notification tone="warning" title="Touches an off-limits topic">
                <p>
                  {offLimitsHits} {offLimitsHits === 1 ? 'question mentions' : 'questions mention'}{' '}
                  a topic your brief marks off limits. Reword or remove them.
                </p>
              </Notification>
            )}
            {readOnly ? (
              <GuideReadOnly guide={draft.guide} />
            ) : (
              <GuideEditor guide={draft.guide} method={draft.method} onChange={setGuide} />
            )}
          </>
        ) : (
          <p className="type-body-sm text-fg-secondary">
            No guide yet. {readOnly ? '' : 'Write one above, or add sections yourself.'}
          </p>
        )}
        {!hasGuide && !readOnly && (
          <GuideEditor guide={draft.guide} method={draft.method} onChange={setGuide} />
        )}
      </div>
    </section>
  );
}

function GuideReadOnly({ guide }: { guide: Guide }) {
  return (
    <div className="flex flex-col gap-3">
      {guide.sections.map((s) => (
        <div key={s.id}>
          <h3 className="text-sm font-medium text-fg">{s.title}</h3>
          <ol className="list-decimal pl-5 type-body-sm text-fg">
            {s.questions.map((q) => (
              <li key={q.id}>{q.text}</li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
