import type { AIProvider, AIProviderResult, AITask } from '../../types';
import type { AnalyzeSourceInput, AnalyzeSourceOutput } from '../../tasks/analyze-source.v1';
import type {
  ExtractObservationsV2Input,
  ExtractObservationsV2Output,
} from '../../tasks/extract-observations.v2';
import type { SuggestTagsInput, SuggestTagsOutput } from '../../tasks/suggest-tags.v1';
import type { SuggestThemesInput, SuggestThemesOutput } from '../../tasks/suggest-themes.v1';
import { ref } from '../../tasks/refs';
import { findSignals, keywords, type SignalHit, type SignalKind } from './signals';

/**
 * Resigna Basic: the free suggestion engine. It calls no model and costs
 * nothing. It reads the same consent-filtered input as Claude and answers in
 * the same shape, using word lists (signals.ts) and simple counting, so free
 * workspaces get the whole suggest → review flow. Claude replaces it on the
 * paid plan. Every suggestion still cites exact words and waits for a person.
 */
export class RulesProvider implements AIProvider {
  readonly id = 'resigna-basic';
  readonly free = true;

  async runTask<I, O>(task: AITask<I, O>, input: I): Promise<AIProviderResult> {
    let output: unknown;
    const key = `${task.id}@${task.version}`;
    if (key === 'analyze-source@1') output = analyzeSource(input as AnalyzeSourceInput);
    else if (key === 'extract-observations@2')
      output = extractObservations(input as ExtractObservationsV2Input);
    else if (key === 'suggest-tags@1') output = suggestTags(input as SuggestTagsInput);
    else if (key === 'suggest-themes@1') output = suggestThemes(input as SuggestThemesInput);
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

function describe(hits: SignalHit[]): string {
  const top = hits.slice(0, 2);
  return top.map((h) => `${h.label} (“${h.phrase}”)`).join(' and ');
}

export function analyzeSource(i: AnalyzeSourceInput): AnalyzeSourceOutput {
  const topic = new Set(keywords([i.studyGoal ?? '', ...i.researchQuestions].join(' ')));
  const candidates: {
    segment: string;
    quote: string;
    why: string;
    score: number;
    order: number;
  }[] = [];

  i.segments.forEach((seg, n) => {
    if (seg.isResearcher) return;
    const body = seg.text.replace(LABEL, '');
    const parts = sentences(body);
    for (let k = 0; k < parts.length; k++) {
      let quote = parts[k]!;
      // A very short sentence carries little on its own: keep the next one with it.
      if (wordCount(quote) < 7 && parts[k + 1]) {
        const start = body.indexOf(quote);
        const next = parts[k + 1]!;
        const end = body.indexOf(next, start + quote.length) + next.length;
        if (start >= 0 && end > start) quote = body.slice(start, end);
      }
      const words = wordCount(quote);
      if (words < 4 || words > 80) continue;
      const hits = findSignals(quote);
      const shared = [...new Set(keywords(quote))].filter((w) => topic.has(w));
      const score = hits.reduce((s, h) => s + h.weight, 0) + Math.min(shared.length, 2);
      if (hits.length === 0 || score < 3) continue;
      const why = [
        `Describes ${describe(hits)}.`,
        shared.length ? `Relates to your study (“${shared.slice(0, 2).join('”, “')}”).` : null,
      ]
        .filter(Boolean)
        .join(' ');
      candidates.push({ segment: ref('S', n), quote, why, score, order: n * 1000 + k });
    }
  });

  const limit = Math.min(40, Math.max(5, Math.ceil(i.segments.length / 3)));
  const seen = new Set<string>();
  const quotes = candidates
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .filter((c) => (seen.has(c.quote) ? false : (seen.add(c.quote), true)))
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
  const study = new Set(keywords([i.studyGoal ?? '', ...i.researchQuestions].join(' ')));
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
      .filter(([w, c]) => !names.has(w) && (c >= 2 || group.length === 1))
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
      });
    }
  }
  return { observations: observations.slice(0, 25) };
}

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
    for (const h of findSignals(e.text)) {
      const k = KIND_TAG[h.kind];
      if (have.has(k.tag.toLowerCase()) || picks.some((p) => p.tag === k.tag)) continue;
      const existingName = i.existingTags.find((t) => t.name.toLowerCase() === k.tag.toLowerCase());
      picks.push({
        evidence: ref('E', n),
        tag: existingName?.name ?? k.tag,
        category: existingName?.category ?? k.category,
        why: `Describes ${h.label} (“${h.phrase}”).`,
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
 * Groups observations into themes: first by a tag that several share, then by
 * a word that several mention (in the observation or its quotes). Each
 * observation goes in one theme; the rest stay unsorted for a person to place.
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

  return { themes: themes.slice(0, 12) };
}
