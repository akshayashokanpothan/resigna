import type { AIProvider, AIProviderResult, AITask } from '../../types';
import type { AnalyzeSourceInput, AnalyzeSourceOutput } from '../../tasks/analyze-source.v1';
import type {
  ExtractObservationsV2Input,
  ExtractObservationsV2Output,
} from '../../tasks/extract-observations.v2';
import type { SuggestTagsInput, SuggestTagsOutput } from '../../tasks/suggest-tags.v1';
import type { SuggestThemesInput, SuggestThemesOutput } from '../../tasks/suggest-themes.v1';
import type { DraftInsightsInput, DraftInsightsOutput } from '../../tasks/draft-insights.v1';
import type { DetectPatternsInput, DetectPatternsOutput } from '../../tasks/detect-patterns.v1';
import type { FindGapsInput, FindGapsOutput } from '../../tasks/find-gaps.v1';
import type {
  SuggestOpportunitiesInput,
  SuggestOpportunitiesOutput,
} from '../../tasks/suggest-opportunities.v1';
import type { DraftPersonaInput, DraftPersonaOutput } from '../../tasks/draft-persona.v1';
import type { DraftArtifactInput, DraftArtifactOutput } from '../../tasks/draft-artifact.v1';
import type { DraftStudyGuideInput, DraftStudyGuideOutput } from '../../tasks/draft-study-guide.v1';
import { buildBasicGuide } from '@/modules/planner/domain/guide';
import { ref } from '../../tasks/refs';
import { findPositive, findSignals, keywords, type SignalHit, type SignalKind } from './signals';

/**
 * Resigna Basic: the free suggestion engine. It calls no model and costs
 * nothing. It reads the same consent-filtered input as Claude and answers in
 * the same shape, using word lists (signals.ts) and simple counting, so free
 * workspaces get the whole suggest → review flow. Claude replaces it on the
 * paid plan. Every suggestion still cites exact words and waits for a person.
 */
export class RulesProvider implements AIProvider {
  readonly id = 'resigna-basic';
  readonly name = 'Resigna Basic';
  readonly free = true;

  async runTask<I, O>(task: AITask<I, O>, input: I): Promise<AIProviderResult> {
    let output: unknown;
    const key = `${task.id}@${task.version}`;
    if (key === 'analyze-source@1') output = analyzeSource(input as AnalyzeSourceInput);
    else if (key === 'extract-observations@2')
      output = extractObservations(input as ExtractObservationsV2Input);
    else if (key === 'suggest-tags@1') output = suggestTags(input as SuggestTagsInput);
    else if (key === 'suggest-themes@1') output = suggestThemes(input as SuggestThemesInput);
    else if (key === 'draft-insights@1') output = draftInsights(input as DraftInsightsInput);
    else if (key === 'detect-patterns@1') output = detectPatterns(input as DetectPatternsInput);
    else if (key === 'find-gaps@1') output = findGaps(input as FindGapsInput);
    else if (key === 'suggest-opportunities@1')
      output = suggestOpportunities(input as SuggestOpportunitiesInput);
    else if (key === 'draft-persona@1') output = draftPersona(input as DraftPersonaInput);
    else if (key === 'draft-artifact@1') output = draftArtifact(input as DraftArtifactInput);
    else if (key === 'draft-study-guide@1') output = draftStudyGuide(input as DraftStudyGuideInput);
    else throw new Error(`Resigna Basic can't do ${key} yet.`);
    return { output, usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 }, model: 'basic-1' };
  }
}

// Evidence and personal data ------------------------------------------------------

/** A turn's lead-in: an optional timestamp ("[00:01:23]", "00:01:23") and speaker label ("P01:"). */
const LABEL = /^(?:\[?\d{1,2}(?::\d{2}){1,2}(?:[.,]\d+)?\]?\s*)?(?:[\p{L}\p{N} ._-]{1,40}:\s*)?/u;

/** Sentences of a text, as exact substrings. */
export function sentences(text: string): string[] {
  return (text.match(/[^.!?\n]+(?:[.!?]+["'”’)]*|$)/gu) ?? []).map((s) => s.trim()).filter(Boolean);
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Why a quote matters, in plain words: the strongest signal, and a second one if there is one. */
function describe(hits: SignalHit[]): string {
  const [first, second] = hits;
  if (!first) return '';
  const lead = `${first.reason} (“${first.phrase}”).`;
  if (!second) return lead;
  const more = second.reason.charAt(0).toLowerCase() + second.reason.slice(1);
  return `${lead} Also ${more} (“${second.phrase}”).`;
}

/**
 * Study words worth naming as a link to the study. A single short, common word
 * ("first", "week") says little, so it takes two shared words, or one longer one.
 */
function studyLink(shared: string[]): string | null {
  const strong = shared.filter((w) => w.length >= 6);
  const named = shared.length >= 2 ? shared : strong;
  if (named.length === 0) return null;
  return `Touches on your study (“${named.slice(0, 2).join('”, “')}”).`;
}

/** Whether two quotes from the same turn share any of their text. */
const overlaps = (a: { at: number; end: number }, b: { at: number; end: number }) =>
  a.at < b.end && b.at < a.end;

export function analyzeSource(i: AnalyzeSourceInput): AnalyzeSourceOutput {
  const topic = new Set(keywords([i.studyGoal ?? '', ...i.researchQuestions].join(' ')));
  const candidates: {
    segment: string;
    quote: string;
    why: string;
    score: number;
    order: number;
    turn: number;
    at: number;
    end: number;
  }[] = [];

  i.segments.forEach((seg, n) => {
    if (seg.isResearcher) return;
    const body = seg.text.replace(LABEL, '');
    const parts = sentences(body);
    for (let k = 0; k < parts.length; k++) {
      let quote = parts[k]!;
      let at = body.indexOf(quote);
      // A very short sentence carries little on its own: keep the next one with it.
      if (wordCount(quote) < 7 && parts[k + 1]) {
        const next = parts[k + 1]!;
        const end = body.indexOf(next, at + quote.length) + next.length;
        if (at >= 0 && end > at) quote = body.slice(at, end);
      }
      if (at < 0) at = 0;
      const words = wordCount(quote);
      if (words < 4 || words > 80) continue;
      const hits = findSignals(quote);
      const shared = [...new Set(keywords(quote))].filter((w) => topic.has(w));
      const score = hits.reduce((s, h) => s + h.weight, 0) + Math.min(shared.length, 2);
      if (hits.length === 0 || score < 3) continue;
      const why = [describe(hits), studyLink(shared)].filter(Boolean).join(' ');
      candidates.push({
        segment: ref('S', n),
        quote,
        why,
        score,
        order: n * 1000 + k,
        turn: n,
        at,
        end: at + quote.length,
      });
    }
  });

  const limit = Math.min(40, Math.max(5, Math.ceil(i.segments.length / 3)));
  // Strongest first; a quote that shares text with one already kept is the
  // same moment said twice, so it is left out (E2E issue #3).
  const kept: typeof candidates = [];
  for (const c of candidates.sort((a, b) => b.score - a.score || a.order - b.order)) {
    if (kept.some((k) => k.turn === c.turn && overlaps(k, c))) continue;
    kept.push(c);
  }
  const quotes = kept
    .slice(0, limit)
    .sort((a, b) => a.order - b.order)
    .map(({ segment, quote, why }) => ({ segment, quote, why }));

  return { quotes, personalData: findPersonalData(i) };
}

// Lead-ins are matched in any case; the name itself must be capitalised.
const NAME =
  /\b(?:[Mm]y name is|[Mm]y name['’]s|[Ii]['’]m called|[Cc]all me|[Tt]his is)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/g;
const ORG =
  /\b(?:[Ww]ork(?:s|ed|ing)? (?:at|for)|[Ee]mployed by|[Jj]ob at|[Ii]['’]m at|[Jj]oined)\s+([A-Z][\w&'-]*(?:\s+(?:[A-Z][\w&'-]+|&|of)(?=[\s,.;!?]|$))*)/g;
// "I am Meera Nair": only two capitalised words count, so "I am Indian" isn't flagged.
const SELF_INTRO = /\bI(?:\s+am|['’]m)\s+([A-Z][a-z]+\s[A-Z][a-z]+)\b/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Eight or more digits, with optional +, spaces, dashes, dots or brackets between them.
const PHONE = /(?<![\w.])\+?\(?\d(?:[\d\s().-]*\d){7,}(?![\w])/g;
const ADDRESS =
  /\b\d{1,5}[,]?\s+(?:[A-Z][a-z]+\s){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Nagar|Marg|Drive|Dr|Close|Way)\b/g;

function findPersonalData(i: AnalyzeSourceInput): AnalyzeSourceOutput['personalData'] {
  const out: AnalyzeSourceOutput['personalData'] = [];
  i.segments.forEach((seg, n) => {
    for (const m of seg.text.matchAll(NAME)) {
      out.push({
        segment: ref('S', n),
        text: m[1]!,
        category: 'name',
        why: 'Someone introduces themselves by name.',
      });
    }
    for (const m of seg.text.matchAll(SELF_INTRO)) {
      out.push({
        segment: ref('S', n),
        text: m[1]!,
        category: 'name',
        why: 'Someone introduces themselves by name.',
      });
    }
    for (const m of seg.text.matchAll(EMAIL)) {
      out.push({
        segment: ref('S', n),
        text: m[0],
        category: 'email',
        why: 'An email address.',
      });
    }
    for (const m of seg.text.matchAll(PHONE)) {
      if ((m[0].match(/\d/g) ?? []).length < 8 || m[0].length > 200) continue;
      out.push({
        segment: ref('S', n),
        text: m[0].trim(),
        category: 'phone',
        why: 'Looks like a phone number.',
      });
    }
    for (const m of seg.text.matchAll(ORG)) {
      out.push({
        segment: ref('S', n),
        text: m[1]!.replace(/\s+(?:&|of)$/, '').trim(),
        category: 'organisation',
        why: 'Names the place someone works, which can identify them.',
      });
    }
    for (const m of seg.text.matchAll(ADDRESS)) {
      out.push({
        segment: ref('S', n),
        text: m[0],
        category: 'address',
        why: 'Looks like a street address.',
      });
    }
  });
  return out.slice(0, 60);
}

// Observations ---------------------------------------------------------------------

const KIND_OF: Record<SignalKind, ExtractObservationsV2Output['observations'][number]['kind']> = {
  pain_point: 'pain_point',
  need: 'need',
  workaround: 'behaviour',
  behaviour: 'behaviour',
  emotion: 'motivation',
  expectation: 'expectation',
  goal: 'goal',
};

const TEMPLATE: Record<SignalKind, (topic: string) => string> = {
  pain_point: (t) => `People run into trouble with ${t}`,
  need: (t) => `People ask for something better around ${t}`,
  workaround: (t) => `People work around ${t} on their own`,
  behaviour: (t) => `People describe a routine around ${t}`,
  emotion: (t) => `${cap(t)} brings out strong feelings`,
  expectation: (t) => `${cap(t)} doesn't work the way people expect`,
  goal: (t) => `People are trying to get ${t} done`,
};

/** Words ending like verbs ("calling", "happened") usually make weaker topics than nouns. */
const verbLike = (w: string) => /(?:ing|ed)$/.test(w);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Words capitalised mid-sentence: names of people and companies, which make poor topics and may be personal data. */
function properNouns(texts: string[]): Set<string> {
  return new Set(
    texts.flatMap((t) =>
      [...t.matchAll(/(?<=[\p{Ll},;] )\p{Lu}[\p{Ll}'’-]+/gu)].map((m) => m[0].toLowerCase()),
    ),
  );
}

export function extractObservations(i: ExtractObservationsV2Input): ExtractObservationsV2Output {
  const items = i.evidence.map((e, n) => ({
    ref: ref('E', n),
    participant: e.participant,
    hits: findSignals(e.text),
    words: [...new Set(keywords(e.text))],
  }));
  const existing = new Set(i.existing.map((s) => s.toLowerCase()));
  const study = new Set(
    keywords(
      [
        i.studyGoal ?? '',
        ...i.researchQuestions,
        ...(i.brief ? [i.brief.goal ?? '', i.brief.decision ?? '', ...i.brief.questions] : []),
      ].join(' '),
    ),
  );
  // Resigna Basic only matches words: it says which brief question an observation shares the
  // most words with, or "outside". It never judges supports or contradicts.
  const briefQuestions = (i.brief?.questions ?? []).map((q) => new Set(keywords(q)));
  const relevance = (words: string[]): string | undefined => {
    if (!i.brief) return undefined;
    let best = 0;
    let bestOverlap = 0;
    briefQuestions.forEach((qw, n) => {
      const overlap = words.filter((w) => qw.has(w)).length;
      if (overlap > bestOverlap) {
        best = n + 1;
        bestOverlap = overlap;
      }
    });
    return best > 0 ? `Q${best}` : 'outside';
  };
  // Names of people and companies (capitalised mid-sentence) make poor topics and may be personal data.
  const names = properNouns(i.evidence.map((e) => e.text));
  const observations: ExtractObservationsV2Output['observations'] = [];

  const byKind = new Map<SignalKind, typeof items>();
  for (const it of items) {
    const kind = it.hits[0]?.kind;
    if (!kind) continue;
    byKind.set(kind, [...(byKind.get(kind) ?? []), it]);
  }

  for (const [kind, group] of byKind) {
    // Topics: words that several quotes of this kind share, most shared first,
    // then words from the study goal, then longer (usually more specific) words.
    const counts = new Map<string, number>();
    for (const it of group) for (const w of it.words) counts.set(w, (counts.get(w) ?? 0) + 1);
    const topics = [...counts.entries()]
      .filter(([w, c]) => !names.has(w) && !vagueTopic(w) && (c >= 2 || group.length === 1))
      .sort(
        (a, b) =>
          b[1] - a[1] ||
          Number(study.has(b[0])) - Number(study.has(a[0])) ||
          Number(verbLike(a[0])) - Number(verbLike(b[0])) ||
          b[0].length - a[0].length,
      )
      .slice(0, 3);
    const used = new Set<string>();
    for (const [topic] of topics) {
      const cited = group.filter((it) => it.words.includes(topic) && !used.has(it.ref));
      if (cited.length === 0) continue;
      cited.forEach((it) => used.add(it.ref));
      const content = `${TEMPLATE[kind](`“${topic}”`)}.`;
      if (existing.has(content.toLowerCase())) continue;
      const who = [...new Set(cited.map((c) => c.participant).filter(Boolean))];
      observations.push({
        kind: KIND_OF[kind],
        content,
        why:
          `${cited.length} quote${cited.length === 1 ? '' : 's'} ` +
          `${who.length ? `from ${who.join(', ')} ` : ''}` +
          `${cited.length === 1 ? 'describes' : 'describe'} ${cited[0]!.hits[0]!.label} ` +
          `and ${cited.length === 1 ? 'mentions' : 'mention'} “${topic}”.`,
        evidence: cited.map((c) => c.ref),
        ...(i.brief ? { relevantTo: relevance(cited.flatMap((c) => c.words)) } : {}),
      });
    }
  }
  return { observations: observations.slice(0, 25) };
}

/**
 * Words that say how or when, not what: "People run into trouble with
 * “afterwards”" tells a researcher nothing (E2E issue #7).
 */
const VAGUE_TOPICS = new Set(
  (
    'afterwards afterward already anymore anyway before later maybe almost enough either else ' +
    'ever instead though together without within whatever whenever everyone everybody somebody ' +
    'somewhere anywhere everywhere quite rather pretty little first second third last next ' +
    'week weeks today yesterday tomorrow morning evening night'
  ).split(' '),
);
/** Nouns and verbs that end in -ly, unlike adverbs such as "roughly". */
const LY_WORDS = new Set(
  'family families supply reply apply assembly anomaly italy july rally ally bully'.split(' '),
);
const vagueTopic = (w: string) =>
  VAGUE_TOPICS.has(w) || (w.length > 4 && w.endsWith('ly') && !LY_WORDS.has(w));

// Tags -----------------------------------------------------------------------------

const KIND_TAG: Record<
  SignalKind,
  { tag: string; category: SuggestTagsOutput['tags'][number]['category'] }
> = {
  pain_point: { tag: 'Pain point', category: 'pain_point' },
  need: { tag: 'Need', category: 'need' },
  workaround: { tag: 'Workaround', category: 'behaviour' },
  behaviour: { tag: 'Habit', category: 'behaviour' },
  emotion: { tag: 'Strong feeling', category: 'emotion' },
  expectation: { tag: 'Expectation', category: 'custom' },
  goal: { tag: 'Goal', category: 'custom' },
};

export function suggestTags(i: SuggestTagsInput): SuggestTagsOutput {
  const tags: SuggestTagsOutput['tags'] = [];
  // Quotes whose words sit inside another, longer quote: tagging both would
  // suggest the same tag twice for one moment.
  const norm = i.evidence.map((e) => e.text.trim().toLowerCase());
  const inside = new Set(
    norm.flatMap((t, n) =>
      norm.some((o, m) => m !== n && o.length > t.length && o.includes(t)) ? [n] : [],
    ),
  );
  i.evidence.forEach((e, n) => {
    const have = new Set(e.tags.map((t) => t.toLowerCase()));
    const text = e.text.toLowerCase();
    const picks: SuggestTagsOutput['tags'] = [];
    // The project's own tags first, when every word of the tag is in the quote.
    for (const t of i.existingTags) {
      const words = t.name.toLowerCase().split(/\s+/);
      if (!have.has(t.name.toLowerCase()) && words.every((w) => text.includes(w))) {
        picks.push({
          evidence: ref('E', n),
          tag: t.name,
          category: t.category,
          why: `The quote mentions “${t.name.toLowerCase()}”.`,
        });
      }
    }
    // One kind tag per quote: its strongest signal. Two one-word reasons on
    // one quote read as guesswork (E2E issue #4).
    for (const h of findSignals(e.text).slice(0, 1)) {
      const k = KIND_TAG[h.kind];
      if (have.has(k.tag.toLowerCase()) || picks.some((p) => p.tag === k.tag)) continue;
      // The same words are already a longer quote that will get this tag.
      if (inside.has(n)) continue;
      const existingName = i.existingTags.find((t) => t.name.toLowerCase() === k.tag.toLowerCase());
      picks.push({
        evidence: ref('E', n),
        tag: existingName?.name ?? k.tag,
        category: existingName?.category ?? k.category,
        why: `${h.reason} (“${h.phrase}”).`,
      });
    }
    tags.push(...picks.slice(0, 3));
  });
  return { tags: tags.slice(0, 120) };
}

// Themes ---------------------------------------------------------------------------

/** Tags that name a kind of observation rather than a topic; a theme called "Pain point" says little. */
const KIND_TAG_NAMES = new Set(Object.values(KIND_TAG).map((t) => t.tag.toLowerCase()));

/** Words from the observation sentences Resigna Basic writes ("People run into trouble with…"). */
const THEME_STOPWORDS = new Set(
  (
    'people person someone everyone participant participants user users customer customers ' +
    'trouble problem problems issue issues something better around work works worked own ' +
    'describe describes described routine brings strong feeling feelings expect expects expected ' +
    'trying done ask asks asked wants want needs need hard easy'
  ).split(' '),
);

/** "reminders" and "reminder" count as one word. */
const singular = (w: string) => (w.length > 4 && /[^suiy']s$/.test(w) ? w.slice(0, -1) : w);

/**
 * Groups observations into themes. When the board already has themes, each new
 * observation that fits one (its tag names the theme, it shares a tag with the
 * theme's observations, or it mentions the theme's name) is suggested into it.
 * The rest are grouped into new themes: first by a tag that several share, then
 * by a word that several mention (in the observation or its quotes). Each
 * observation goes in one place; the rest stay unsorted for a person to place.
 */
export function suggestThemes(i: SuggestThemesInput): SuggestThemesOutput {
  const items = i.observations.map((o, n) => ({
    ref: ref('O', n),
    participants: o.participants,
    tags: [...new Set(o.tags.map((t) => t.trim()).filter(Boolean))],
    words: new Set(
      keywords([o.text, ...o.evidence.map((e) => e.text)].join(' '))
        .filter((w) => !THEME_STOPWORDS.has(w))
        .map(singular),
    ),
  }));
  const existing = new Set(i.existingThemes.map((t) => t.trim().toLowerCase()));
  const study = new Set(keywords([i.studyGoal ?? '', ...i.researchQuestions].join(' ')));
  const names = properNouns(
    i.observations.flatMap((o) => [o.text, ...o.evidence.map((e) => e.text)]),
  );
  const used = new Set<string>();
  const themes: SuggestThemesOutput['themes'] = [];
  const additions: SuggestThemesOutput['additions'] = [];

  // 0. New observations that fit a theme the board already has.
  const targets = i.themes.map((t, n) => {
    const tagCounts = new Map<string, { name: string; count: number }>();
    for (const o of t.observations) {
      for (const tag of new Set(o.tags.map((x) => x.trim()).filter(Boolean))) {
        const key = tag.toLowerCase();
        if (KIND_TAG_NAMES.has(key)) continue;
        const entry = tagCounts.get(key) ?? { name: tag, count: 0 };
        entry.count++;
        tagCounts.set(key, entry);
      }
    }
    const nameWords = keywords(t.name)
      .filter((w) => !THEME_STOPWORDS.has(w))
      .map(singular);
    return {
      ref: ref('T', n),
      name: t.name,
      key: t.name.trim().toLowerCase(),
      tagCounts,
      nameWords,
    };
  });
  for (const it of items) {
    let best: { ref: string; score: number; why: string } | null = null;
    for (const t of targets) {
      let score = 0;
      let why = '';
      const own = it.tags.map((x) => x.toLowerCase());
      if (own.includes(t.key) && !KIND_TAG_NAMES.has(t.key)) {
        score += 3;
        why = `Tagged “${t.name}”, like this theme.`;
      }
      const shared = own
        .map((x) => t.tagCounts.get(x))
        .filter((e): e is { name: string; count: number } => !!e)
        .sort((a, b) => b.count - a.count);
      if (shared.length) {
        score += 2 * shared.length;
        const top = shared[0]!;
        why ||= `Shares the tag “${top.name}” with ${top.count} ${top.count === 1 ? 'observation' : 'observations'} in this theme.`;
      }
      if (t.nameWords.length && t.nameWords.every((w) => it.words.has(w))) {
        score += 2;
        why ||= `Mentions “${t.nameWords.join(' ')}”, which the theme is named after.`;
      }
      if (score >= 2 && (!best || score > best.score)) best = { ref: t.ref, score, why };
    }
    if (best) {
      used.add(it.ref);
      additions.push({ observation: it.ref, theme: best.ref, why: best.why });
    }
  }

  const add = (name: string, group: typeof items, reason: (n: number, who: string) => string) => {
    const free = group.filter((it) => !used.has(it.ref));
    if (free.length < 2 || existing.has(name.toLowerCase())) return false;
    if (themes.some((t) => t.name.toLowerCase() === name.toLowerCase())) return false;
    free.forEach((it) => used.add(it.ref));
    const who = [...new Set(free.flatMap((it) => it.participants))].sort();
    themes.push({
      name,
      why: reason(free.length, who.length ? ` from ${who.join(', ')}` : ''),
      observations: free.map((it) => it.ref),
    });
    return true;
  };

  // 1. Shared tags, most shared first. The tag keeps the researcher's own spelling.
  const byTag = new Map<string, { name: string; group: typeof items }>();
  for (const it of items) {
    for (const t of it.tags) {
      const key = t.toLowerCase();
      if (KIND_TAG_NAMES.has(key)) continue;
      const entry = byTag.get(key) ?? { name: t, group: [] };
      entry.group.push(it);
      byTag.set(key, entry);
    }
  }
  for (const { name, group } of [...byTag.values()].sort(
    (a, b) => b.group.length - a.group.length || a.name.localeCompare(b.name),
  )) {
    add(name, group, (n, who) => `${n} observations${who} share the tag “${name}”.`);
  }

  // 2. Shared words among what's left: most shared, then study words, then nouns, then longer.
  for (;;) {
    const counts = new Map<string, number>();
    for (const it of items) {
      if (used.has(it.ref)) continue;
      for (const w of it.words) if (!names.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    const best = [...counts.entries()]
      .filter(
        ([w, c]) => c >= 2 && !existing.has(w) && !themes.some((t) => t.name.toLowerCase() === w),
      )
      .sort(
        (a, b) =>
          b[1] - a[1] ||
          Number(study.has(b[0])) - Number(study.has(a[0])) ||
          Number(verbLike(a[0])) - Number(verbLike(b[0])) ||
          b[0].length - a[0].length ||
          a[0].localeCompare(b[0]),
      )[0];
    if (!best || themes.length >= 12) break;
    const [word] = best;
    const added = add(
      cap(word),
      items.filter((it) => it.words.has(word)),
      (n, who) => `${n} observations${who} mention “${word}”.`,
    );
    if (!added) break;
  }

  return { themes: themes.slice(0, 12), additions };
}

// Insights ---------------------------------------------------------------------------

/** What most of a theme's quotes describe, as the rest of "N of M participants …". */
const FINDING: Record<SignalKind, (topic: string, one: boolean) => string> = {
  pain_point: (t, one) => `${one ? 'runs' : 'run'} into trouble with ${t}`,
  need: (t, one) => `${one ? 'wants' : 'want'} a better way to handle ${t}`,
  workaround: (t, one) => `${one ? 'works' : 'work'} around ${t} on their own`,
  behaviour: (t, one) => `${one ? 'has' : 'have'} a routine around ${t}`,
  emotion: (t, one) => `${one ? 'feels' : 'feel'} strongly about ${t}`,
  expectation: (t, one) => `${one ? 'expects' : 'expect'} ${t} to work differently`,
  goal: (t, one) => `${one ? 'is' : 'are'} trying to get ${t} done`,
};

/** Kinds of finding that a "this works fine for me" quote pushes back on. */
const PUSHED_BACK_BY_POSITIVE = new Set<SignalKind>([
  'pain_point',
  'need',
  'workaround',
  'expectation',
  'emotion',
]);

function share(n: number, total: number): string {
  if (total <= 0) return n === 1 ? 'One participant' : `${n} participants`;
  if (n >= total) return total === 1 ? 'The participant' : `All ${total} participants`;
  if (n / total > 0.5) return `Most participants (${n} of ${total})`;
  if (n === 1) return `One participant (1 of ${total})`;
  return `Some participants (${n} of ${total})`;
}

/**
 * One draft per theme: what most of its quotes describe, how many people it
 * rests on, the quotes that support it, and quotes elsewhere in the project
 * that mention the same topic but say it goes well (they push back).
 */
export function draftInsights(i: DraftInsightsInput): DraftInsightsOutput {
  const refOf = new Map(i.evidence.map((e, n) => [e.id, ref('E', n)]));
  const byId = new Map(i.evidence.map((e) => [e.id, e]));
  const existing = new Set(i.existing.map((s) => s.trim().toLowerCase()));
  const insights: DraftInsightsOutput['insights'] = [];

  i.themes.forEach((t, n) => {
    const quotes = t.evidenceIds
      .map((id) => byId.get(id))
      .filter((e): e is NonNullable<typeof e> => !!e);
    if (quotes.length === 0) return;
    // The kind most of the theme's quotes share.
    const kinds = new Map<SignalKind, typeof quotes>();
    for (const q of quotes) {
      const kind = findSignals(q.text)[0]?.kind;
      if (kind) kinds.set(kind, [...(kinds.get(kind) ?? []), q]);
    }
    const [kind, backing] = [...kinds.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [
      null,
      quotes,
    ];
    const supports = backing.length ? backing : quotes;
    const people = [
      ...new Set(supports.map((q) => q.participant).filter((p): p is string => !!p)),
    ].sort();
    const topic = `“${t.name.toLowerCase()}”`;
    const count = Math.max(people.length, 1);
    const one = count === 1;
    const statement = `${share(count, i.totalParticipants)} ${
      kind ? FINDING[kind](topic, one) : `${one ? 'talks' : 'talk'} about ${topic}`
    }.`;
    if (existing.has(statement.toLowerCase())) return;

    // Push-back: quotes in the project that name the topic (or sit in the theme) and say it goes well.
    const words = new Set(keywords(t.name).map(singular));
    const inTheme = new Set(t.evidenceIds);
    const against =
      kind && PUSHED_BACK_BY_POSITIVE.has(kind)
        ? i.evidence.filter((e) => {
            if (supports.some((s) => s.id === e.id)) return false;
            const positive = findPositive(e.text);
            if (!positive || findSignals(e.text).some((h) => h.kind === 'pain_point')) return false;
            return (
              inTheme.has(e.id) ||
              keywords(e.text)
                .map(singular)
                .some((w) => words.has(w))
            );
          })
        : [];
    const againstPeople = [
      ...new Set(against.map((q) => q.participant).filter((p): p is string => !!p)),
    ].sort();

    const ratio = i.totalParticipants > 0 ? people.length / i.totalParticipants : 0;
    let level =
      ratio >= 0.6 && supports.length >= 4 ? 2 : people.length >= 2 || supports.length >= 3 ? 1 : 0;
    if (against.length) level = Math.max(0, level - 1);
    const confidence = (['low', 'medium', 'high'] as const)[level]!;
    const confidenceBasis =
      [
        i.totalParticipants > 0
          ? `${people.length} of ${i.totalParticipants} ${i.totalParticipants === 1 ? 'participant' : 'participants'}`
          : `${people.length} ${people.length === 1 ? 'participant' : 'participants'}`,
        `${supports.length} supporting ${supports.length === 1 ? 'quote' : 'quotes'}`,
        against.length
          ? `${against.length} ${against.length === 1 ? 'quote pushes' : 'quotes push'} back${againstPeople.length ? ` (${againstPeople.join(', ')})` : ''}`
          : 'nothing pushes back',
      ].join(', ') + '.';

    insights.push({
      statement,
      themes: [ref('T', n)],
      supports: supports.map((q) => refOf.get(q.id)!).slice(0, 20),
      contradicts: against.map((q) => refOf.get(q.id)!).slice(0, 10),
      confidence,
      confidenceBasis,
      why: `From the theme “${t.name}”: ${supports.length} of its ${quotes.length} ${
        quotes.length === 1 ? 'quote' : 'quotes'
      } ${kind ? `describe ${SIGNAL_LABEL[kind]}` : 'mention it'}${people.length ? `, from ${people.join(', ')}` : ''}.`,
    });
  });
  return { insights: insights.slice(0, 20) };
}

const SIGNAL_LABEL: Record<SignalKind, string> = {
  pain_point: 'a pain point',
  need: 'a need',
  workaround: 'a workaround',
  behaviour: 'a habit',
  emotion: 'a strong feeling',
  expectation: 'an expectation',
  goal: 'a goal',
};

// Patterns ---------------------------------------------------------------------------

/**
 * Topics that come up across several interviews: a tag several quotes share,
 * or a word several quotes mention, in at least two different sources. Quotes
 * that mention the topic but say it goes well push back. Strongest first: most
 * interviews, then most people, then most quotes. A topic that already has a
 * theme or a card, or that mostly repeats a stronger pattern, is skipped.
 */
export function detectPatterns(i: DetectPatternsInput): DetectPatternsOutput {
  const names = properNouns(i.evidence.map((e) => e.text));
  const study = new Set(
    keywords([i.studyGoal ?? '', ...i.researchQuestions].join(' ')).map(singular),
  );
  const existing = new Set(
    i.existingTopics.flatMap((t) => {
      const key = t.trim().toLowerCase();
      return [key, singular(key)];
    }),
  );
  const items = i.evidence.map((e, n) => {
    const hits = findSignals(e.text);
    return {
      ref: ref('E', n),
      source: e.sourceId,
      participant: e.participant,
      pushesBack: !!findPositive(e.text) && !hits.some((h) => h.kind === 'pain_point'),
      words: new Set(
        keywords(e.text)
          .filter((w) => !THEME_STOPWORDS.has(w) && !names.has(w))
          .map(singular),
      ),
      tags: [...new Set(e.tags.map((t) => t.trim()).filter(Boolean))].filter(
        (t) => !KIND_TAG_NAMES.has(t.toLowerCase()),
      ),
    };
  });

  type Candidate = { topic: string; byTag: boolean; members: typeof items };
  const candidates = new Map<string, Candidate>();
  const addTo = (key: string, topic: string, byTag: boolean, it: (typeof items)[number]) => {
    const c = candidates.get(key) ?? { topic, byTag, members: [] };
    if (!c.members.includes(it)) c.members.push(it);
    candidates.set(key, c);
  };
  for (const it of items) {
    for (const t of it.tags) addTo(`tag:${t.toLowerCase()}`, t, true, it);
    for (const w of it.words) addTo(`word:${w}`, w, false, it);
  }

  const scored = [...candidates.values()]
    .filter(
      (c) => !existing.has(c.topic.toLowerCase()) && !existing.has(singular(c.topic.toLowerCase())),
    )
    .map((c) => {
      const supports = c.members.filter((m) => !m.pushesBack);
      const against = c.members.filter((m) => m.pushesBack);
      const sources = new Set(supports.map((m) => m.source)).size;
      const people = new Set(supports.map((m) => m.participant).filter(Boolean)).size;
      return { ...c, supports, against, sources, people };
    })
    .filter((c) => c.sources >= 2)
    .sort(
      (a, b) =>
        b.sources - a.sources ||
        b.people - a.people ||
        b.supports.length - a.supports.length ||
        Number(b.byTag) - Number(a.byTag) ||
        Number(study.has(b.topic)) - Number(study.has(a.topic)) ||
        Number(verbLike(a.topic)) - Number(verbLike(b.topic)) ||
        b.topic.length - a.topic.length ||
        a.topic.localeCompare(b.topic),
    );

  const patterns: DetectPatternsOutput['patterns'] = [];
  const chosen: Set<string>[] = [];
  for (const c of scored) {
    if (patterns.length >= 6) break;
    const refs = new Set(c.supports.map((m) => m.ref));
    // Mostly the same quotes as a stronger pattern: one card is enough.
    if (chosen.some((set) => [...refs].filter((r) => set.has(r)).length / refs.size >= 0.8))
      continue;
    chosen.push(refs);
    const who = [
      ...new Set(c.supports.map((m) => m.participant).filter((p): p is string => !!p)),
    ].sort();
    const quotes = `${c.supports.length} ${c.supports.length === 1 ? 'quote' : 'quotes'}${
      who.length ? ` from ${who.join(', ')}` : ''
    }`;
    patterns.push({
      topic: c.topic,
      why: c.byTag
        ? `${quotes} across ${c.sources} interviews are tagged “${c.topic}”.`
        : `${quotes} across ${c.sources} interviews mention “${c.topic}”.`,
      supports: c.supports.map((m) => m.ref).slice(0, 30),
      contradicts: c.against.map((m) => m.ref).slice(0, 10),
    });
  }
  return { patterns };
}

// Gaps and contradictions ---------------------------------------------------------

/** Words that ask a question rather than name its subject. */
const QUESTION_WORDS = new Set(
  'what which where when why who whom whose how does do did make makes made happen happens ' +
    'think feel feels currently today'.split(' '),
);

/** A rough stem, so "book" finds "booking" and "cancel" finds "cancelled". */
function stem(w: string): string {
  let s = singular(w);
  const m = /^(.{3,}?)(?:ing|ed)$/.exec(s);
  if (m) s = m[1]!;
  if (/([b-df-hj-np-rtv-z])\1$/.test(s) && !s.endsWith('ss')) s = s.slice(0, -1);
  return s;
}

const quoteCount = (n: number) => `${n} ${n === 1 ? 'quote' : 'quotes'}`;

/**
 * Gaps: research questions that one quote or none touches, or that only one
 * person speaks to; and themes resting on one person when several took part.
 * Contradictions: themes with quotes that show trouble and quotes that say it
 * works well. Matching is on the same content words as patterns.
 */
export function findGaps(i: FindGapsInput): FindGapsOutput {
  const existing = new Set(i.existingTopics.map((t) => t.trim().toLowerCase()));
  const items = i.evidence.map((e, n) => ({
    ref: ref('E', n),
    id: e.id,
    participant: e.participant,
    words: new Set(keywords(e.text).map(stem)),
    pain: findSignals(e.text).some((h) => h.kind === 'pain_point'),
    positive: !!findPositive(e.text),
  }));
  const byId = new Map(items.map((it) => [it.id, it]));
  const peopleOf = (list: typeof items) =>
    [...new Set(list.map((it) => it.participant).filter((p): p is string => !!p))].sort();
  const of = (people: string[]) =>
    i.totalParticipants > 0 ? `${people.length} of ${i.totalParticipants}` : `${people.length}`;

  const gaps: FindGapsOutput['gaps'] = [];
  for (const q of i.researchQuestions) {
    const topic = q
      .trim()
      .replace(/[?.!\s]+$/u, '')
      .slice(0, 120);
    if (!topic || existing.has(topic.toLowerCase())) continue;
    const words = [
      ...new Set(
        keywords(q)
          .filter((w) => !QUESTION_WORDS.has(w) && !THEME_STOPWORDS.has(w))
          .map(stem),
      ),
    ];
    if (!words.length) continue;
    const touching = items.filter((it) => words.some((w) => it.words.has(w)));
    const people = peopleOf(touching);
    const thin = touching.length <= 1 || (i.totalParticipants >= 3 && people.length <= 1);
    if (!thin) continue;
    const looked = words
      .slice(0, 3)
      .map((w) => `“${w}”`)
      .join(', ');
    gaps.push({
      topic,
      theme: null,
      why:
        touching.length === 0
          ? `No accepted quote touches this question yet (looked for ${looked}).`
          : `Only ${quoteCount(touching.length)} from ${of(people)} participants ${
              touching.length === 1 ? 'touches' : 'touch'
            } this question (${looked}).`,
      supports: touching.map((it) => it.ref).slice(0, 30),
    });
  }

  const contradictions: FindGapsOutput['contradictions'] = [];
  i.themes.forEach((t, n) => {
    const quotes = t.evidenceIds
      .map((id) => byId.get(id))
      .filter((x): x is (typeof items)[number] => !!x);
    if (!quotes.length) return;
    const people = peopleOf(quotes);
    const key = t.name.trim().toLowerCase();
    if (i.totalParticipants >= 3 && people.length === 1 && !existing.has(key)) {
      gaps.push({
        topic: t.name.trim().slice(0, 120),
        theme: ref('T', n),
        why: `“${t.name}” rests on ${of(people)} participants (${people[0]}). Hear from more people before relying on it.`,
        supports: quotes.map((it) => it.ref).slice(0, 30),
      });
    }
    const trouble = quotes.filter((it) => it.pain);
    const fine = quotes.filter((it) => it.positive && !it.pain);
    if (trouble.length && fine.length && !existing.has(key)) {
      contradictions.push({
        theme: ref('T', n),
        why: `${quoteCount(trouble.length)} ${trouble.length === 1 ? 'shows' : 'show'} trouble with “${t.name}”, ${quoteCount(fine.length)} ${fine.length === 1 ? 'says' : 'say'} it works well.`,
        supports: trouble.map((it) => it.ref).slice(0, 30),
        contradicts: fine.map((it) => it.ref).slice(0, 30),
      });
    }
  });

  return { gaps: gaps.slice(0, 12), contradictions: contradictions.slice(0, 12) };
}

// Opportunities (Phase 6a) ------------------------------------------------------------

/** The finding phrases draftInsights writes, so its own insights map back to their kind. */
const FINDING_KIND: [RegExp, SignalKind][] = [
  [/\b(?:runs?|ran) into trouble with\b/i, 'pain_point'],
  [/\bwants? a better way to handle\b/i, 'need'],
  [/\bworks? around\b/i, 'workaround'],
  [/\bha(?:s|ve) a routine around\b/i, 'behaviour'],
  [/\bfeels? strongly about\b/i, 'emotion'],
  [/\bexpects? .+ to work differently\b/i, 'expectation'],
  [/\b(?:is|are) trying to get\b/i, 'goal'],
];

const HMW: Record<SignalKind, (topic: string) => string> = {
  pain_point: (t) => `How might we make ${t} less of a struggle for people?`,
  need: (t) => `How might we give people a better way to handle ${t}?`,
  workaround: (t) => `How might we make ${t} work so people don't need workarounds?`,
  behaviour: (t) => `How might we fit ${t} into the routines people already have?`,
  emotion: (t) => `How might we help people feel more confident about ${t}?`,
  expectation: (t) => `How might we make ${t} work the way people expect?`,
  goal: (t) => `How might we help people get ${t} done with less effort?`,
};

function insightKind(statement: string): SignalKind | null {
  for (const [pattern, kind] of FINDING_KIND) if (pattern.test(statement)) return kind;
  return findSignals(statement)[0]?.kind ?? null;
}

/** What the insight is about: its first theme, a quoted topic, or its main words. */
function insightTopic(i: SuggestOpportunitiesInput['insights'][number]): string | null {
  const theme = i.themes[0]?.trim();
  if (theme) return theme.toLowerCase();
  const quoted = /[“"]([^”"]{2,60})[”"]/.exec(i.statement)?.[1];
  if (quoted) return quoted.toLowerCase();
  const words = keywords(i.statement).filter((w) => !THEME_STOPWORDS.has(w));
  return words.length ? words.slice(0, 2).join(' ') : null;
}

/**
 * One "How might we" per problem: insights that share a topic and kind become
 * one opportunity citing all of them. Insights that describe no problem
 * (nothing to solve) and ones without a topic are skipped.
 */
export function suggestOpportunities(i: SuggestOpportunitiesInput): SuggestOpportunitiesOutput {
  const existing = new Set(i.existing.map((s) => s.trim().toLowerCase()));
  const groups = new Map<
    string,
    { topic: string; kind: SignalKind | null; refs: string[]; statements: string[] }
  >();
  i.insights.forEach((insight, n) => {
    const topic = insightTopic(insight);
    if (!topic) return;
    const kind = insightKind(insight.statement);
    const key = `${kind ?? 'any'}:${topic}`;
    const group = groups.get(key) ?? { topic, kind, refs: [], statements: [] };
    group.refs.push(ref('I', n));
    group.statements.push(insight.statement);
    groups.set(key, group);
  });

  const opportunities: SuggestOpportunitiesOutput['opportunities'] = [];
  for (const g of groups.values()) {
    const topic = `“${g.topic}”`;
    const statement = g.kind ? HMW[g.kind](topic) : `How might we improve ${topic} for people?`;
    if (existing.has(statement.toLowerCase())) continue;
    opportunities.push({
      statement,
      insights: g.refs,
      why:
        g.statements.length === 1
          ? `From the insight “${g.statements[0]}”${g.kind ? `, which describes ${SIGNAL_LABEL[g.kind]}` : ''}.`
          : `From ${g.statements.length} insights about ${topic}${g.kind ? ` that describe ${SIGNAL_LABEL[g.kind]}` : ''}.`,
    });
  }
  return { opportunities: opportunities.slice(0, 30) };
}

// Personas (Phase 6b) -----------------------------------------------------------------

type PersonaSection = 'goals' | 'needs' | 'painPoints' | 'behaviours';

const PERSONA_SECTION: Record<SignalKind, PersonaSection> = {
  goal: 'goals',
  need: 'needs',
  expectation: 'needs',
  pain_point: 'painPoints',
  emotion: 'painPoints',
  behaviour: 'behaviours',
  workaround: 'behaviours',
};

const PERSONA_LINE: Record<SignalKind, (topic: string) => string> = {
  goal: (t) => `Wants to get ${t} done with as little effort as possible.`,
  need: (t) => `Needs a better way to handle ${t}.`,
  expectation: (t) => `Expects ${t} to just work.`,
  pain_point: (t) => `Gets frustrated by ${t}.`,
  emotion: (t) => `Feels strongly about ${t}.`,
  behaviour: (t) => `Has a routine around ${t}.`,
  workaround: (t) => `Works around ${t} on their own.`,
};

/** Attribute names that describe who someone is, for the persona's name. */
const ROLE_KEY = /^(?:role|job|job title|title|occupation|segment|profession)$/i;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * A persona from accepted insights: each insight becomes a line in the section
 * its kind belongs to (pain points, needs, goals, behaviours), worded about the
 * person and citing the insight and up to two of its quotes. A pain point also
 * gives a goal ("wants it to go smoothly"). Insights of no clear kind become
 * behaviours in their own words. Up to three quotes from different people
 * bring it to life. Named by the role most participants share, or the main topic.
 */
export function draftPersona(i: DraftPersonaInput): DraftPersonaOutput {
  const evidenceRef = new Map(i.evidence.map((e, n) => [e.id, ref('E', n)]));
  const sections: Record<PersonaSection, Map<string, { insights: string[]; quotes: string[] }>> = {
    goals: new Map(),
    needs: new Map(),
    painPoints: new Map(),
    behaviours: new Map(),
  };
  const add = (section: PersonaSection, text: string, insightRef: string, quotes: string[]) => {
    const line = sections[section].get(text) ?? { insights: [], quotes: [] };
    if (!line.insights.includes(insightRef)) line.insights.push(insightRef);
    for (const q of quotes)
      if (!line.quotes.includes(q) && line.quotes.length < 2) line.quotes.push(q);
    sections[section].set(text, line);
  };

  const topics: string[] = [];
  i.insights.forEach((insight, n) => {
    const insightRef = ref('I', n);
    const quotes = insight.evidenceIds
      .map((id) => evidenceRef.get(id))
      .filter((r): r is string => !!r)
      .slice(0, 2);
    const kind = insightKind(insight.statement);
    const topic = insightTopic(insight);
    if (topic) topics.push(topic);
    if (!kind || !topic) {
      add('behaviours', cap(insight.statement.trim().replace(/[.!?]*$/, '.')), insightRef, quotes);
      return;
    }
    const t = `“${topic}”`;
    add(PERSONA_SECTION[kind], PERSONA_LINE[kind](t), insightRef, quotes);
    if (kind === 'pain_point') add('goals', `Wants ${t} to go smoothly.`, insightRef, []);
  });

  const lines = (section: PersonaSection) =>
    [...sections[section]].slice(0, 8).map(([text, l]) => ({ text, ...l }));

  // Quotes: one per insight, from different people where possible, long enough to read.
  const byId = new Map(i.evidence.map((e) => [e.id, e]));
  const picked: string[] = [];
  const people = new Set<string | null>();
  for (const pass of [true, false]) {
    for (const insight of i.insights) {
      if (picked.length >= 3) break;
      const quote = insight.evidenceIds
        .map((id) => byId.get(id))
        .find(
          (e) =>
            !!e &&
            !picked.includes(e.id) &&
            wordCount(e.text) >= 4 &&
            (!pass || !people.has(e.participant)),
        );
      if (!quote) continue;
      picked.push(quote.id);
      people.add(quote.participant);
    }
  }

  // Who it rests on: participant codes, and attributes most of them share.
  const total = i.participants.length;
  const shared: string[] = [];
  const counts = new Map<string, { key: string; value: string; n: number }>();
  for (const p of i.participants)
    for (const [key, value] of Object.entries(p.attributes)) {
      if (!value.trim()) continue;
      const k = `${key.toLowerCase()}=${value.trim().toLowerCase()}`;
      const c = counts.get(k) ?? { key, value: value.trim(), n: 0 };
      c.n++;
      counts.set(k, c);
    }
  for (const c of [...counts.values()].sort((a, b) => b.n - a.n))
    if (c.n / total > 0.5 && shared.length < 4)
      shared.push(`${cap(c.key)}: ${c.value} (${c.n} of ${total})`);
  const role = [...counts.values()]
    .filter((c) => ROLE_KEY.test(c.key))
    .sort((a, b) => b.n - a.n)[0];

  const mainTopic = topics[0];
  const name = role
    ? `The ${role.value.toLowerCase()}`
    : mainTopic
      ? `The ${mainTopic} user`
      : 'Primary persona';
  const firstLine = lines('painPoints')[0] ?? lines('needs')[0] ?? lines('goals')[0];
  const summary = [
    `Drafted from ${plural(i.insights.length, 'accepted insight')}${total ? ` and ${plural(total, 'participant')}` : ''}.`,
    firstLine
      ? `Above all, ${firstLine.text.charAt(0).toLowerCase()}${firstLine.text.slice(1)}`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
  const basedOn = [
    total ? i.participants.map((p) => p.label).join(', ') : 'No participants linked yet',
    ...shared,
  ].join(' · ');

  return {
    name: name.slice(0, 80),
    summary: summary.slice(0, 400),
    basedOn: basedOn.slice(0, 300),
    goals: lines('goals'),
    needs: lines('needs'),
    painPoints: lines('painPoints'),
    behaviours: lines('behaviours'),
    quotes: picked.map((id) => ({ quote: evidenceRef.get(id)! })),
  };
}

// Journey maps, reports, summaries, opportunity maps (Phase 6c) -------------------------

type ArtifactLineOut = DraftArtifactOutput['lines'][number];

const JOURNEY_LANE: Record<SignalKind, 'doing' | 'thinking' | 'painPoints'> = {
  behaviour: 'doing',
  workaround: 'doing',
  goal: 'doing',
  need: 'thinking',
  expectation: 'thinking',
  emotion: 'thinking',
  pain_point: 'painPoints',
};

/** Words that place a moment before or after the main task; anything else is "during". */
const BEFORE_WORDS =
  /\b(?:before|first|start(?:s|ing)?|find(?:ing)?|search(?:ing)?|choos(?:e|ing)|sign(?:ing)? up|decid(?:e|ing)|plan(?:s|ning)?)\b/i;
const AFTER_WORDS =
  /\b(?:after(?:wards)?|later|follow(?:ing)? up|remind(?:er|ers|ing)?|chas(?:e|ing)|again|every (?:month|week)|renew(?:s|ing)?)\b/i;

const PRIORITY_ORDER = { now: 0, next: 1, later: 2 } as const;

/** Up to `max` quotes, one per insight, from different people first, long enough to read. */
function pickQuotes(i: DraftArtifactInput, insights: DraftArtifactInput['insights'], max: number) {
  const byId = new Map(i.evidence.map((e) => [e.id, e]));
  const picked: string[] = [];
  const people = new Set<string | null>();
  for (const pass of [true, false]) {
    for (const insight of insights) {
      if (picked.length >= max) break;
      const quote = insight.evidenceIds
        .map((id) => byId.get(id))
        .find(
          (e) =>
            !!e &&
            !picked.includes(e.id) &&
            wordCount(e.text) >= 4 &&
            (!pass || !people.has(e.participant)),
        );
      if (!quote) continue;
      picked.push(quote.id);
      people.add(quote.participant);
    }
  }
  return picked;
}

/**
 * Journey maps, reports, summaries and opportunity maps from accepted
 * insights and opportunities. Every line cites what it comes from; a report's
 * background and method are context and cite nothing. A journey map uses
 * three stages (before, during, after) and places each line by the words in
 * the insight and its quotes; the researcher can rename and move them.
 */
export function draftArtifact(i: DraftArtifactInput): DraftArtifactOutput {
  const insightRef = new Map(i.insights.map((s, n) => [s.id, ref('I', n)]));
  const evidenceRef = new Map(i.evidence.map((e, n) => [e.id, ref('E', n)]));
  const textOf = new Map(i.evidence.map((e) => [e.id, e.text]));
  const quotesOf = (insight: DraftArtifactInput['insights'][number], max = 2) =>
    insight.evidenceIds
      .map((id) => evidenceRef.get(id))
      .filter((r): r is string => !!r)
      .slice(0, max);
  const opportunities = i.opportunities
    .map((o, n) => ({ ...o, ref: ref('O', n) }))
    .sort(
      (a, b) =>
        (a.priority ? PRIORITY_ORDER[a.priority] : 3) -
        (b.priority ? PRIORITY_ORDER[b.priority] : 3),
    );
  const oppLine = (
    o: (typeof opportunities)[number],
    section: string,
    stage: number | null = null,
  ) =>
    ({
      section,
      text: o.title,
      opportunities: [o.ref],
      insights: o.insightIds.map((id) => insightRef.get(id)).filter((r): r is string => !!r),
      quotes: [],
      stage,
    }) satisfies ArtifactLineOut;
  const quoteLines = (max: number): ArtifactLineOut[] =>
    pickQuotes(i, i.insights, max).map((id) => ({
      section: 'quotes',
      text: '',
      insights: [],
      opportunities: [],
      quotes: [evidenceRef.get(id)!],
      stage: null,
    }));
  const people = `${plural(i.sources, 'source')} and ${plural(i.participants, 'participant')}`;

  if (i.type === 'journey_map') {
    const stageOf = new Map<string, number>();
    const lines: ArtifactLineOut[] = [];
    const push = (lane: string, stage: number, text: string, insight: string, quotes: string[]) => {
      const key = `${lane}:${stage}:${text}`;
      const same = lines.find((l) => `${l.section}:${l.stage}:${l.text}` === key);
      if (same) {
        if (!same.insights.includes(insight)) same.insights.push(insight);
        for (const q of quotes) if (!same.quotes.includes(q)) same.quotes.push(q);
        return;
      }
      lines.push({ section: lane, text, insights: [insight], opportunities: [], quotes, stage });
    };
    i.insights.forEach((insight, n) => {
      const words = [
        insight.statement,
        ...insight.evidenceIds.map((id) => textOf.get(id) ?? ''),
      ].join(' ');
      const stage = BEFORE_WORDS.test(words) ? 1 : AFTER_WORDS.test(words) ? 3 : 2;
      stageOf.set(insight.id, stage);
      const kind = insightKind(insight.statement);
      const topic = insightTopic(insight);
      const lane = kind ? JOURNEY_LANE[kind] : 'doing';
      const text =
        kind && topic
          ? PERSONA_LINE[kind](`“${topic}”`)
          : cap(insight.statement.trim().replace(/[.!?]*$/, '.'));
      push(lane, stage, text, ref('I', n), quotesOf(insight, 1));

      // The quotes behind a pain point often also show what people do and
      // feel; give those their own lines so every lane has something to start
      // from. Each cites the insight and the quote it comes from.
      if (!topic) return;
      for (const want of ['doing', 'thinking'] as const) {
        if (want === lane) continue;
        for (const id of insight.evidenceIds) {
          const quote = textOf.get(id);
          const r = evidenceRef.get(id);
          if (!quote || !r) continue;
          const hit = findSignals(quote).find((h) => JOURNEY_LANE[h.kind] === want);
          if (!hit) continue;
          const at = BEFORE_WORDS.test(quote) ? 1 : AFTER_WORDS.test(quote) ? 3 : stage;
          push(want, at, PERSONA_LINE[hit.kind](`“${topic}”`), ref('I', n), [r]);
          break;
        }
      }
    });
    for (const o of opportunities) {
      const stage = o.insightIds.map((id) => stageOf.get(id)).find((s) => !!s) ?? 2;
      lines.push(oppLine(o, 'opportunities', stage));
    }
    return {
      name: `${i.projectName}: journey map`.slice(0, 120),
      summary: `Drafted from ${plural(i.insights.length, 'accepted insight')} and ${plural(i.opportunities.length, 'opportunity', 'opportunities')}. Stages are a starting point: rename them and move lines to fit the journey.`,
      stages: ['Before', 'During', 'After'],
      lines: lines.slice(0, 80),
    };
  }

  if (i.type === 'opportunity_map') {
    // Columns are themes: each opportunity sits under the theme most of its insights share.
    const insightThemes = new Map(i.insights.map((s) => [s.id, s.themes[0]?.trim()]));
    const themeOf = (o: (typeof opportunities)[number]) => {
      const tally = new Map<string, number>();
      for (const id of o.insightIds) {
        const t = insightThemes.get(id);
        if (t) tally.set(t, (tally.get(t) ?? 0) + 1);
      }
      return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    };
    const themes = [...new Set(opportunities.map(themeOf).filter((t): t is string => !!t))].slice(
      0,
      8,
    );
    const count = (p: string | null) => opportunities.filter((o) => o.priority === p).length;
    return {
      name: `${i.projectName}: opportunity map`.slice(0, 120),
      summary: `${plural(opportunities.length, 'opportunity', 'opportunities')}: ${count('now')} now, ${count('next')} next, ${count('later')} later, ${count(null)} not prioritised yet.`,
      stages: themes,
      lines: opportunities.map((o) => {
        const theme = themeOf(o);
        const n = theme ? themes.indexOf(theme) : -1;
        return oppLine(o, o.priority ?? 'unprioritised', n >= 0 ? n + 1 : null);
      }),
    };
  }

  // Findings: insights with the most quotes first.
  const ranked = [...i.insights].sort((a, b) => b.evidenceIds.length - a.evidenceIds.length);
  const finding = (insight: DraftArtifactInput['insights'][number]): ArtifactLineOut => ({
    section: 'findings',
    text: cap(insight.statement.trim()),
    insights: [insightRef.get(insight.id)!],
    opportunities: [],
    quotes: quotesOf(insight),
    stage: null,
  });

  if (i.type === 'summary') {
    return {
      name: `${i.projectName}: research summary`.slice(0, 120),
      summary: `The main findings from ${people}, and what happens next.`,
      stages: [],
      lines: [
        ...ranked.slice(0, 5).map(finding),
        ...opportunities.slice(0, 5).map((o) => oppLine(o, 'nextSteps')),
        ...quoteLines(3),
      ],
    };
  }

  // Report.
  const context = (section: string, text: string): ArtifactLineOut => ({
    section,
    text,
    insights: [],
    opportunities: [],
    quotes: [],
    stage: null,
  });
  return {
    name: `${i.projectName}: research report`.slice(0, 120),
    summary: `${plural(i.insights.length, 'finding')} from ${people}${i.opportunities.length ? `, with ${plural(i.opportunities.length, 'recommendation')}` : ''}.`,
    stages: [],
    lines: [
      ...i.studyGoals.map((g) => context('background', cap(g.trim()))),
      context(
        'method',
        `We drew on ${people}${i.methods.length ? `, using ${i.methods.join(', ')}` : ''}.`,
      ),
      ...ranked.map(finding),
      ...opportunities.map((o) => oppLine(o, 'recommendations')),
      ...quoteLines(5),
    ].slice(0, 80),
  };
}

// Study guide ---------------------------------------------------------------------

/** The guide Basic writes: a fixed, sound structure filled from the study and brief. */
export function draftStudyGuide(i: DraftStudyGuideInput): DraftStudyGuideOutput {
  const { guide } = buildBasicGuide(i);
  const rqs = i.researchQuestions.map((r) => r.replace(/\s+/g, ' ').trim());
  return {
    sections: guide.sections.map((s) => ({
      title: s.title,
      minutes: s.minutes,
      questions: s.questions.map((q) => {
        const at = q.forQuestion ? rqs.indexOf(q.forQuestion) : -1;
        return {
          text: q.text,
          kind: q.kind,
          probes: q.probes,
          options: q.options,
          researchQuestion: at >= 0 ? at + 1 : null,
        };
      }),
    })),
  };
}
