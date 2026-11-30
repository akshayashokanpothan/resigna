import {
  analyzeSourceV1,
  detectPatternsV1,
  draftInsightsV1,
  extractObservationsV2,
  suggestTagsV1,
  suggestThemesV1,
} from '../tasks';
import { resolveRef } from '../tasks/refs';
import { observationEvidenceIds } from '../tasks/extract-observations.v2';
import { evidenceIdOfTag } from '../tasks/suggest-tags.v1';
import { themeObservationIds } from '../tasks/suggest-themes.v1';
import { insightSupportIds, insightThemeIds } from '../tasks/draft-insights.v1';
import { patternContradictIds, patternSupportIds } from '../tasks/detect-patterns.v1';
import {
  contradictionSides,
  contradictionThemeId,
  findGapsV1,
  gapThemeId,
} from '../tasks/find-gaps.v1';
import type { AIProvider, AITask } from '../types';
import type { EvalReport, EvalStudy, GroundingError } from './types';

/** Stable fake UUIDs, so a report reads the same on every run. */
const uuid = (kind: number, n: number) =>
  `00000000-0000-4000-8${kind.toString(16).padStart(3, '0')}-${String(n).padStart(12, '0')}`;

const norm = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'");

interface Quote {
  id: string;
  sourceId: string;
  participant: string | null;
  text: string;
  tags: string[];
}

/**
 * Runs a study through the whole chain, the way the app does: quotes from each
 * interview, then tags, observations, themes, insights and pattern cards. Each
 * step's output must parse against the task's schema and cite only what it was
 * given; anything else is a grounding error. Recall scores say how much of
 * what a researcher would pick out the engine found.
 */
export async function runEval(provider: AIProvider, study: EvalStudy): Promise<EvalReport> {
  const errors: GroundingError[] = [];

  async function step<I, O>(
    task: AITask<I, O>,
    rawInput: unknown,
  ): Promise<{ input: I; output: O } | null> {
    const input = task.input.parse(rawInput);
    const { output: raw } = await provider.runTask(task, input);
    const parsed = task.output.safeParse(raw);
    if (!parsed.success) {
      errors.push({
        task: task.id,
        message: `Output doesn't match the schema: ${parsed.error.message}`,
      });
      return null;
    }
    const output = parsed.data;
    const sent = new Set(task.evidenceIds(input));
    for (const id of task.citedEvidenceIds(output, input))
      if (!sent.has(id))
        errors.push({ task: task.id, message: `Cites evidence it wasn't given: ${id}` });
    if (task.segmentIds && task.citedSegmentIds) {
      const segs = new Set(task.segmentIds(input));
      for (const id of task.citedSegmentIds(output, input))
        if (!segs.has(id))
          errors.push({ task: task.id, message: `Cites a segment it wasn't given: ${id}` });
    }
    return { input, output };
  }

  // 1. Quotes and personal data, one interview at a time.
  const quotes: Quote[] = [];
  const flagged: string[] = [];
  for (const [s, source] of study.sources.entries()) {
    const sourceId = uuid(1, s);
    const segments = source.turns.map(([speaker, text], n) => ({
      id: uuid(2, s * 100 + n),
      speaker,
      isResearcher: speaker !== source.participant,
      participant: speaker === source.participant ? source.participant : null,
      text,
    }));
    const r = await step(analyzeSourceV1, {
      studyGoal: study.studyGoal,
      researchQuestions: study.researchQuestions,
      sourceType: 'interview_transcript',
      segments,
    });
    if (!r) continue;
    for (const q of r.output.quotes) {
      const seg = segments.find((g) => g.id === resolveRef('S', segments, q.segment));
      if (!seg) {
        errors.push({
          task: analyzeSourceV1.id,
          message: `Quote cites an unknown segment ${q.segment}`,
        });
        continue;
      }
      if (seg.isResearcher)
        errors.push({ task: analyzeSourceV1.id, message: `Quotes the researcher: “${q.quote}”` });
      if (!seg.text.includes(q.quote))
        errors.push({
          task: analyzeSourceV1.id,
          message: `Quote isn't word for word: “${q.quote}”`,
        });
      quotes.push({
        id: uuid(3, quotes.length),
        sourceId,
        participant: seg.participant,
        text: q.quote,
        tags: [],
      });
    }
    for (const p of r.output.personalData) {
      const seg = segments.find((g) => g.id === resolveRef('S', segments, p.segment));
      if (!seg || !seg.text.includes(p.text))
        errors.push({
          task: analyzeSourceV1.id,
          message: `Personal data not in its segment: “${p.text}”`,
        });
      flagged.push(p.text);
    }
  }

  const counts: EvalReport['counts'] = {
    quotes: quotes.length,
    personalData: flagged.length,
    tags: 0,
    observations: 0,
    themes: 0,
    insights: 0,
    patterns: 0,
    gaps: 0,
    contradictions: 0,
  };
  const base = { studyGoal: study.studyGoal, researchQuestions: study.researchQuestions };
  const patternTopics: string[] = [];

  if (quotes.length) {
    // 2. Tags on every quote.
    const tags = await step(suggestTagsV1, {
      studyGoal: study.studyGoal,
      existingTags: [],
      evidence: quotes.map((q) => ({ id: q.id, text: q.text, tags: [] })),
    });
    for (const t of tags?.output.tags ?? []) {
      const q = quotes.find((x) => x.id === evidenceIdOfTag(t, tags!.input));
      if (q && !q.tags.includes(t.tag)) {
        q.tags.push(t.tag);
        counts.tags++;
      }
    }

    // 3. Observations, each resting on quotes.
    const obs = await step(extractObservationsV2, {
      ...base,
      existing: [],
      evidence: quotes.map((q) => ({ id: q.id, participant: q.participant, text: q.text })),
    });
    const observations = (obs?.output.observations ?? [])
      .map((o, n) => ({
        id: uuid(4, n),
        kind: o.kind,
        text: o.content,
        evidenceIds: observationEvidenceIds(o, obs!.input),
      }))
      .filter((o) => {
        if (o.evidenceIds.length) return true;
        errors.push({
          task: extractObservationsV2.id,
          message: `Observation rests on no quote: “${o.text}”`,
        });
        return false;
      });
    counts.observations = observations.length;

    // 4. Themes grouping two or more observations.
    const byId = new Map(quotes.map((q) => [q.id, q]));
    const themeRun = observations.length
      ? await step(suggestThemesV1, {
          ...base,
          existingThemes: [],
          themes: [],
          observations: observations.map((o) => {
            const ev = o.evidenceIds.map((id) => byId.get(id)!);
            return {
              id: o.id,
              kind: o.kind,
              text: o.text,
              tags: [...new Set(ev.flatMap((e) => e.tags))],
              participants: [
                ...new Set(ev.map((e) => e.participant).filter((p): p is string => !!p)),
              ],
              evidence: ev.map((e) => ({ id: e.id, text: e.text })),
            };
          }),
        })
      : null;
    const themes = (themeRun?.output.themes ?? [])
      .map((t, n) => ({
        id: uuid(5, n),
        name: t.name,
        observationIds: themeObservationIds(t, themeRun!.input),
      }))
      .filter((t) => {
        if (t.observationIds.length >= 2) return true;
        errors.push({
          task: suggestThemesV1.id,
          message: `Theme “${t.name}” groups fewer than two observations`,
        });
        return false;
      });
    counts.themes = themes.length;

    // 5. Insights, each citing quotes from the themes it draws on.
    if (themes.length) {
      const ins = await step(draftInsightsV1, {
        studyGoal: study.studyGoal,
        totalParticipants: study.sources.length,
        existing: [],
        evidence: quotes.map((q) => ({ id: q.id, participant: q.participant, text: q.text })),
        themes: themes.map((t) => {
          const os = observations.filter((o) => t.observationIds.includes(o.id));
          return {
            id: t.id,
            name: t.name,
            observations: os.map((o) => o.text),
            evidenceIds: [...new Set(os.flatMap((o) => o.evidenceIds))],
          };
        }),
      });
      for (const d of ins?.output.insights ?? []) {
        if (!insightThemeIds(d, ins!.input).length)
          errors.push({
            task: draftInsightsV1.id,
            message: `Insight names no theme: “${d.statement}”`,
          });
        if (!insightSupportIds(d, ins!.input).length)
          errors.push({
            task: draftInsightsV1.id,
            message: `Insight has no supporting quote: “${d.statement}”`,
          });
        counts.insights++;
      }
    }

    // 6. Gaps and contradictions, each naming a real theme where it names one.
    if (themes.length) {
      const gaps = await step(findGapsV1, {
        researchQuestions: study.researchQuestions,
        totalParticipants: study.sources.length,
        existingTopics: [],
        themes: themes.map((t) => ({
          id: t.id,
          name: t.name,
          evidenceIds: [
            ...new Set(
              observations
                .filter((o) => t.observationIds.includes(o.id))
                .flatMap((o) => o.evidenceIds),
            ),
          ],
        })),
        evidence: quotes.map((q) => ({
          id: q.id,
          sourceId: q.sourceId,
          participant: q.participant,
          text: q.text,
        })),
      });
      for (const g of gaps?.output.gaps ?? []) {
        if (g.theme && !gapThemeId(g, gaps!.input))
          errors.push({ task: findGapsV1.id, message: `Gap “${g.topic}” names an unknown theme` });
        counts.gaps++;
      }
      for (const c of gaps?.output.contradictions ?? []) {
        const sides = contradictionSides(c, gaps!.input);
        if (
          !contradictionThemeId(c, gaps!.input) ||
          !sides.supports.length ||
          !sides.contradicts.length
        )
          errors.push({
            task: findGapsV1.id,
            message: `Contradiction on ${c.theme} lacks a theme or a side`,
          });
        counts.contradictions++;
      }
    }

    // 7. Pattern cards, each resting on quotes from two or more interviews.
    if (quotes.length >= 2) {
      const pat = await step(detectPatternsV1, {
        ...base,
        existingTopics: [],
        evidence: quotes.map((q) => ({
          id: q.id,
          sourceId: q.sourceId,
          participant: q.participant,
          text: q.text,
          tags: q.tags,
        })),
      });
      for (const p of pat?.output.patterns ?? []) {
        const supports = patternSupportIds(p, pat!.input);
        const sources = new Set(supports.map((id) => byId.get(id)!.sourceId));
        if (sources.size < 2)
          errors.push({
            task: detectPatternsV1.id,
            message: `Pattern “${p.topic}” rests on fewer than two interviews`,
          });
        if (patternContradictIds(p, pat!.input).some((id) => supports.includes(id)))
          errors.push({
            task: detectPatternsV1.id,
            message: `Pattern “${p.topic}” counts a quote both ways`,
          });
        patternTopics.push(p.topic);
      }
      counts.patterns = patternTopics.length;
    }
  }

  const found = (expected: string[], got: string[]) =>
    expected.filter((e) => got.some((g) => norm(g).includes(norm(e)) || norm(e).includes(norm(g))));
  const missedOf = (expected: string[], got: string[]) => {
    const hit = found(expected, got);
    return expected.filter((e) => !hit.includes(e));
  };
  // A pattern counts when its topic and the expected word share a stem ("chase" ↔ "chasing").
  const stem = (w: string) => norm(w).replace(/(ing|ed|es|s|e)$/, '');
  const patternMissed = study.expect.patterns.filter(
    (e) =>
      !patternTopics.some((t) =>
        norm(t)
          .split(/\s+/)
          .some((w) => stem(w) === stem(e)),
      ),
  );
  const missed = {
    quotes: missedOf(
      study.expect.quotes,
      quotes.map((q) => q.text),
    ),
    personalData: study.expect.personalData.filter(
      (e) => !flagged.some((f) => norm(f).includes(norm(e))),
    ),
    patterns: patternMissed,
  };
  const ratio = (m: string[], all: string[]) =>
    all.length ? (all.length - m.length) / all.length : 1;

  return {
    study: study.name,
    engine: provider.id,
    counts,
    recall: {
      quotes: ratio(missed.quotes, study.expect.quotes),
      personalData: ratio(missed.personalData, study.expect.personalData),
      patterns: ratio(missed.patterns, study.expect.patterns),
    },
    missed,
    patterns: patternTopics,
    errors,
  };
}
