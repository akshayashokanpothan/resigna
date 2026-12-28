'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  ChevronDown,
  ClipboardCopy,
  SlidersHorizontal,
  Sparkles,
} from '@/shared/icons';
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
  onSummary,
}: {
  projectId: string;
  study: Study;
  readOnly?: boolean;
  /** Short one-line facts for the chips on the study page. */
  onSummary?: (s: { plan: string; guide: string | null }) => void;
}) {
  const plan = usePlan(projectId, study.id);
  const brief = useBrief(projectId);
  if (plan.isLoading || brief.isLoading) return <Skeleton className="h-40 w-full rounded-card" />;
  const briefData = brief.data;
  const ctx = {
    hypotheses: study.useProjectBrief ? (briefData?.hypotheses ?? []).map((h) => h.text) : [],
    offLimits: briefData?.offLimits ?? [],
    background: study.useProjectBrief ? briefData?.background || null : null,
    briefQuestions: study.useProjectBrief ? (briefData?.researchQuestions ?? []) : [],
  };
  return (
    <PlannerForm
      key={study.id}
      projectId={projectId}
      study={study}
      readOnly={readOnly}
      onSummary={onSummary}
      initial={
        plan.data
          ? planToDraft(plan.data)
          : starterPlan(study, briefData?.participantGroups ?? [], ctx)
      }
      saved={!!plan.data}
      briefTiming={briefData?.timing ?? ''}
      guideContext={ctx}
    />
  );
}

interface GuideContext {
  hypotheses: string[];
  offLimits: string[];
  background: string | null;
  briefQuestions: string[];
}

/** A new plan: groups from the brief, and a starter guide from Resigna Basic so nobody starts blank. */
function starterPlan(study: Study, groups: string[], ctx: GuideContext): PlanDraft {
  const base = defaultPlan(study.methods);
  const draft: PlanDraft = { ...base, participantGroups: groups.slice(0, 10) };
  return { ...draft, ...starterGuide(study, draft, ctx) };
}

function starterGuide(study: Study, plan: PlanDraft, ctx: GuideContext) {
  const { guide } = buildBasicGuide({
    method: plan.method,
    studyTitle: study.title,
    goal: study.goal,
    researchQuestions: study.researchQuestions.length
      ? study.researchQuestions
      : ctx.briefQuestions,
    hypotheses: ctx.hypotheses,
    participantGroups: plan.participantGroups,
    offLimits: ctx.offLimits,
    background: ctx.background,
    sessionMinutes: plan.sessionMinutes,
  });
  return {
    guide,
    guideOrigin: 'basic' as const,
    guideEngine: 'Resigna Basic',
    guideUpdatedAt: null,
  };
}

function PlannerForm({
  projectId,
  study,
  readOnly,
  onSummary,
  initial,
  saved,
  briefTiming,
  guideContext,
}: {
  projectId: string;
  study: Study;
  readOnly: boolean;
  onSummary?: (s: { plan: string; guide: string | null }) => void;
  initial: PlanDraft;
  saved: boolean;
  briefTiming: string;
  guideContext: GuideContext;
}) {
  const { user } = useCurrentUser();
  const save = useSavePlan(projectId, study.id);
  const saveStudy = useSaveStudy(projectId);
  const draftGuide = useDraftGuide(study.id);
  const status = useAIStatus();
  const [draft, setDraft] = useState<PlanDraft>(initial);
  // What is in the database. A brand-new plan has nothing saved until the first change.
  const [baseline, setBaseline] = useState<PlanDraft | null>(saved ? initial : null);
  const [groupsText, setGroupsText] = useState(initial.participantGroups.join('\n'));
  const [start, setStart] = useState(study.startsOn ?? todayIso());
  const [pending, setPending] = useState<StudyGuideResult | null>(null);
  // The guide an applied draft replaced, so Apply can be undone.
  const [replaced, setReplaced] = useState<Guide | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [open, setOpen] = useState(false);

  const survey = draft.method === 'survey';
  const patch = (p: Partial<PlanDraft>) =>
    setDraft((d) => {
      const next = { ...d, ...p };
      // A guide Resigna Basic wrote follows method, groups and length until a person edits it.
      if (
        d.guideOrigin === 'basic' &&
        ('method' in p || 'participantGroups' in p || 'sessionMinutes' in p)
      ) {
        return { ...next, ...starterGuide(study, next, guideContext) };
      }
      return next;
    });

  // Autosave: a moment after the last change.
  const snapshot = JSON.stringify(draft);
  const dirty =
    baseline === null
      ? snapshot !== JSON.stringify(initial)
      : snapshot !== JSON.stringify(baseline);
  const { mutate: savePlan } = save;
  useEffect(() => {
    if (readOnly || !dirty) return;
    const timer = setTimeout(() => {
      const sent = draft;
      savePlan(sent, { onSuccess: () => setBaseline(sent) });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, readOnly]);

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
    setReplaced(draft.guide.sections.length > 0 ? draft.guide : null);
    setDraft((d) => ({
      ...d,
      guide: pending.guide,
      guideOrigin: pending.origin,
      guideEngine: pending.engine,
      guideUpdatedAt: new Date().toISOString(),
    }));
    setPending(null);
  };

  const undoApply = () => {
    if (!replaced) return;
    setDraft((d) => ({
      ...d,
      guide: replaced,
      guideOrigin: 'human',
      guideUpdatedAt: new Date().toISOString(),
    }));
    setReplaced(null);
  };

  const setGuide = (guide: Guide) => {
    setReplaced(null);
    setDraft((d) => ({
      ...d,
      guide,
      guideOrigin: 'human',
      guideUpdatedAt: new Date().toISOString(),
    }));
  };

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
  const unit = survey ? 'answers' : sample === 1 ? 'person' : 'people';
  const summary = `${sample} ${unit} · ${draft.sessionMinutes} min ${survey ? 'to answer' : 'each'} · ${survey ? 'open' : 'fieldwork'} ${shortDate(timeline.fieldworkFrom)} to ${shortDate(timeline.fieldworkTo)} · done by ${shortDate(timeline.analysisTo)}`;
  const saveState = save.isPending
    ? 'Saving…'
    : dirty
      ? 'Unsaved changes'
      : baseline
        ? 'All changes saved'
        : '';

  const guideLine = hasGuide
    ? `${guideQuestionCount(draft.guide)} questions in ${draft.guide.sections.length} sections`
    : 'No guide yet';
  const originLabel =
    hasGuide && draft.guideOrigin
      ? draft.guideOrigin === 'human'
        ? 'edited by you'
        : draft.guideOrigin === 'basic'
          ? 'starter from Resigna Basic'
          : `written by ${draft.guideEngine ?? 'Resigna'}`
      : null;

  const planChip = `${sample} ${unit} · ${Math.max(
    1,
    Math.round(
      (Date.parse(timeline.analysisTo) - Date.parse(timeline.recruitFrom)) / (7 * 86_400_000),
    ),
  )} weeks`;
  const guideChip = hasGuide
    ? survey
      ? `${guideQuestionCount(draft.guide)} questions · ${guideMin} min`
      : `${guideQuestionCount(draft.guide)} questions · ${guideMin} of ${draft.sessionMinutes} min`
    : null;
  useEffect(() => {
    onSummary?.({ plan: planChip, guide: guideChip });
  }, [onSummary, planChip, guideChip]);

  if (!open && !pending) {
    return (
      <section aria-labelledby="study-plan">
        <button
          type="button"
          aria-expanded={false}
          aria-controls="study-plan-body"
          onClick={() => setOpen(true)}
          data-testid="plan-fold"
          className="flex w-full items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-left hover:bg-surface-hover"
        >
          <span id="study-plan" className="min-w-0 truncate text-sm text-fg">
            <span className="font-medium">{GUIDE_LABEL[draft.method]}</span>
            <span className="text-fg-secondary">
              {' · '}
              {guideLine}
              {originLabel ? ` · ${originLabel}` : ''}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm text-fg-secondary">
            Open <ChevronDown aria-hidden className="size-4" />
          </span>
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="study-plan" id="study-plan-body" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="study-plan" className="text-[13px] font-medium text-fg">
          Study plan
        </h2>
        <div className="flex items-center gap-3">
          {!readOnly && (
            <span className="text-xs text-fg-secondary" role="status" data-testid="plan-save-state">
              {saveState}
            </span>
          )}
          {!pending && (
            <Button variant="ghost" size="sm" aria-expanded onClick={() => setOpen(false)}>
              Fold
            </Button>
          )}
        </div>
      </div>

      {/* Step 1: only the two things that shape everything else. */}
      <fieldset
        disabled={readOnly}
        className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-[14rem_1fr]"
      >
        <legend className="sr-only">What are you running</legend>
        <Field label="What are you running?" id="plan-method">
          <Select
            value={draft.method}
            onChange={(e) => {
              const method = e.target.value as PlanMethod;
              patch({
                method,
                ...(draft.guideOrigin === 'basic' || !hasGuide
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
          label="Who will you talk to?"
          id="plan-groups"
          optional
          helperText="One group per line. Each group gets its own sample. Filled in from your project brief when it has them."
        >
          <Textarea
            rows={2}
            value={groupsText}
            placeholder="Shoppers who abandoned checkout"
            onChange={(e) => setGroups(e.target.value)}
          />
        </Field>
      </fieldset>

      {/* Step 2: one line of plan; the numbers behind it are one click away. */}
      <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-fg" data-testid="plan-summary">
            <span className="text-fg-secondary">The plan: </span>
            {summary}
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={adjusting}
            aria-controls="plan-adjust"
            leadingIcon={SlidersHorizontal}
            onClick={() => setAdjusting((v) => !v)}
          >
            {adjusting ? 'Hide details' : 'Adjust'}
          </Button>
        </div>
        {adjusting && (
          <div id="plan-adjust" className="flex flex-col gap-4 border-t border-border pt-4">
            <fieldset disabled={readOnly} className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">Adjust the plan</legend>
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
                    patch({
                      sessionMinutes: Math.min(240, Math.max(5, Number(e.target.value) || 5)),
                    })
                  }
                />
              </Field>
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
                      patch({
                        sessionsPerWeek: Math.min(50, Math.max(1, Number(e.target.value) || 1)),
                      })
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
              <Field label="Start" id="plan-start">
                <DateInput
                  value={start}
                  onChange={(e) => e.target.value && setStart(e.target.value)}
                />
              </Field>
            </fieldset>
            <div className="flex flex-col gap-1 text-sm">
              <p className="text-fg">
                <span className="font-medium" data-testid="sample-recommended">
                  {advice.recommended}
                </span>{' '}
                recommended{advice.invites ? `, invite about ${advice.invites}` : ''}.{' '}
                <span className="text-fg-secondary">{advice.why}</span>
              </p>
              <p className="text-fg-secondary" data-testid="timeline-fieldwork">
                Recruit {shortDate(timeline.recruitFrom)} to {shortDate(timeline.fieldworkFrom)},{' '}
                {survey ? 'survey open' : 'fieldwork'} {shortDate(timeline.fieldworkFrom)} to{' '}
                {shortDate(timeline.fieldworkTo)} ({timeline.fieldworkDays} working days), analysis
                done {shortDate(timeline.analysisTo)}.
              </p>
              {timeline.long && (
                <p className="type-caption text-fg-secondary">
                  That is more than ten weeks of fieldwork. Consider two rounds, so early findings
                  can shape the second.
                </p>
              )}
              {briefTiming && (
                <p className="type-caption text-fg-secondary">Brief timing: {briefTiming}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Step 3: the guide as an outline. Open a section to edit it. */}
      <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="type-label text-fg">{GUIDE_LABEL[draft.method]}</p>
            {hasGuide && draft.guideOrigin && (
              <Badge>
                {draft.guideOrigin === 'human'
                  ? 'Edited by you'
                  : draft.guideOrigin === 'basic'
                    ? 'Starter from Resigna Basic'
                    : `Written by ${draft.guideEngine ?? 'Resigna'}`}
              </Badge>
            )}
          </div>
          {!readOnly && aiOn && (
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={Sparkles}
              disabled={writing || !!pending || atCap}
              isLoading={writing}
              loadingText="Writing…"
              onClick={write}
            >
              {hasGuide ? `Write again with ${engineName}` : `Write with ${engineName}`}
            </Button>
          )}
        </div>
        <p className="type-body-sm text-fg-secondary">
          {aiOn
            ? 'Built from this study’s questions and your project brief. It never reads participant evidence. Review and edit everything before you use it.'
            : 'A starter built from this study’s questions and your project brief. It follows your method and groups until you edit it. AI is off for this workspace.'}
        </p>
        <AIRunSteps runKey={guideRunKey(study.id)} className="w-full" />

        {replaced && !pending && (
          <Notification
            tone="info"
            title="Draft applied"
            action={
              <Button size="sm" variant="ghost" onClick={undoApply}>
                Undo
              </Button>
            }
          >
            <p>
              Your previous guide ({guideQuestionCount(replaced)} questions) is kept until you edit.
            </p>
          </Notification>
        )}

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
            {hasGuide &&
              guideQuestionCount(pending.guide) < guideQuestionCount(draft.guide) / 2 && (
                <p className="mt-1 font-medium">
                  Heads up: this draft has far fewer questions than your guide now (
                  {guideQuestionCount(pending.guide)} instead of {guideQuestionCount(draft.guide)}).
                  You can undo after applying.
                </p>
              )}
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

        {hasGuide && (
          <>
            <p className="type-caption text-fg-secondary" data-testid="guide-summary">
              {guideQuestionCount(draft.guide)} questions in {draft.guide.sections.length} sections,{' '}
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
          </>
        )}
        {readOnly ? (
          <GuideReadOnly guide={draft.guide} />
        ) : (
          <GuideEditor guide={draft.guide} method={draft.method} onChange={setGuide} />
        )}
      </div>

      {/* Finish: only once there is something to finish. */}
      {hasGuide && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leadingIcon={ClipboardCopy} onClick={copy}>
            Copy as Markdown
          </Button>
          {!readOnly && (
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
          )}
        </div>
      )}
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
