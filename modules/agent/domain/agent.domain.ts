import type {
  KnowledgeSearchResults,
  ProjectOverview,
} from '@/modules/knowledge/types/knowledge.types';

/**
 * R-Agent on Resigna Basic (free plan): no AI model. A question becomes a few
 * search words, each is looked up in the workspace's knowledge (themes,
 * insights, accepted quotes), and the hits are ranked by how many words they
 * match. The answer only states what it found and cites every quote it shows.
 */

const STOPWORDS = new Set(
  `a about above after again all also am an and any are as at be because been before being
  below between both but by can could did do does doing down during each few for from further
  get got had has have having he her here hers him his how i if in into is it its itself just
  let me more most my no nor not now of off on once only or other our out over own same she
  should so some such than that the their them then there these they this those through to too
  under until up very was we were what when where which while who whom why will with would you
  your yours people person participant participants user users customer customers say says said
  tell show give find make think feel feels thing things much many lot lots really way ways
  research study studies interview interviews quote quotes theme themes insight insights
  across around everything anything something summarise summarize summary please getting
  get getting want wants need needs`.split(/\s+/),
);

/** Cut common endings so "frustrates" also finds "frustrating" (search matches parts of words). */
export function stem(word: string): string {
  for (const end of ['ations', 'ation', 'ings', 'ing', 'ers', 'ies', 'ed', 'es', 'er', 'ly', 's']) {
    if (word.endsWith(end) && word.length - end.length >= 4) return word.slice(0, -end.length);
  }
  return word;
}

/** Up to `limit` search words from a question, most specific (longest) first. */
export function searchWords(question: string, limit = 4): string[] {
  const words = question
    .toLowerCase()
    .replace(/[“”"'’`]/g, ' ')
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of words) {
    const s = stem(w);
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out.sort((a, b) => b.length - a.length).slice(0, limit);
}

/** The word as written in the question for each search stem, to show people ("frustrates", not "frustrat"). */
export function wordsAsWritten(question: string, stems: string[]): string[] {
  const words = question.toLowerCase().split(/[^\p{L}\p{N}-]+/u);
  return stems.map((s) => words.find((w) => stem(w) === s) ?? s);
}

/** The project a question names, if any (whole name, or all of its longer words). */
export function projectNamed<P extends { projectName: string }>(
  question: string,
  projects: P[],
): P | null {
  const q = question.toLowerCase();
  const scored = projects
    .map((p) => {
      const name = p.projectName.toLowerCase();
      if (q.includes(name)) return { p, score: 100 + name.length };
      const words = name.split(/\s+/).filter((w) => w.length >= 4);
      return { p, score: words.length && words.every((w) => q.includes(w)) ? words.length : 0 };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.p ?? null;
}

export type AgentIntent = 'next' | 'summary' | 'search';

/** What kind of answer a question needs. */
export function intentOf(question: string, hasProject: boolean): AgentIntent {
  const q = question.toLowerCase();
  if (/\b(next|to ?do|work on|waiting|needs? (me|my)|should i)\b/.test(q)) return 'next';
  if (hasProject && /\b(summari[sz]e|summary|overview|status|where (are|is)|how is)\b/.test(q))
    return 'summary';
  return 'search';
}

type Hit<K extends keyof KnowledgeSearchResults> = KnowledgeSearchResults[K][number] & {
  matched: string[];
};

export interface RankedResults {
  insights: Hit<'insights'>[];
  themes: Hit<'themes'>[];
  quotes: Hit<'quotes'>[];
}

/** Merge one search per word: each hit once, ranked by how many words it matched. */
export function mergeResults(
  perWord: { word: string; results: KnowledgeSearchResults }[],
  projectId?: string | null,
): RankedResults {
  const merge = <K extends keyof KnowledgeSearchResults>(kind: K): Hit<K>[] => {
    const byId = new Map<string, Hit<K>>();
    const order: string[] = [];
    for (const { word, results } of perWord) {
      for (const hit of results[kind] as KnowledgeSearchResults[K]) {
        if (projectId && hit.projectId !== projectId) continue;
        const had = byId.get(hit.id);
        if (had) had.matched.push(word);
        else {
          byId.set(hit.id, { ...hit, matched: [word] } as Hit<K>);
          order.push(hit.id);
        }
      }
    }
    return order
      .map((id, i) => ({ hit: byId.get(id)!, i }))
      .sort((a, b) => b.hit.matched.length - a.hit.matched.length || a.i - b.i)
      .map((x) => x.hit);
  };
  return { insights: merge('insights'), themes: merge('themes'), quotes: merge('quotes') };
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The opening line of a search answer, from what was found. */
export function searchLead(
  words: string[],
  found: RankedResults,
  scope: string | null,
  projectsHit: number,
): string {
  const about = words.map((w) => `“${w}”`).join(', ');
  const total = found.insights.length + found.themes.length + found.quotes.length;
  if (!words.length) return 'Ask about a topic, a project or what to work on next.';
  if (!total)
    return `Nothing in ${scope ?? 'your research'} mentions ${about} yet. Try other words, or add sources that cover it.`;
  const parts = [
    found.insights.length ? n(found.insights.length, 'insight') : null,
    found.themes.length ? n(found.themes.length, 'theme') : null,
    found.quotes.length ? n(found.quotes.length, 'quote') : null,
  ].filter(Boolean);
  const where = scope ?? (projectsHit > 1 ? `${projectsHit} projects` : 'your research');
  return `In ${where}, ${parts.join(', ')} mention ${about}.`;
}

/** A project's state in one line, for "summarise <project>". */
export function projectSummary(p: ProjectOverview): string {
  const cards = p.openPatterns + p.openGaps + p.openContradictions;
  return [
    `${p.projectName} has ${n(p.sources, 'source')} with ${n(p.quotes, 'accepted quote')}`,
    `${n(p.themes, 'theme')} and ${n(p.insights, 'insight')}`,
    cards ? `${n(cards, 'card')} wait for review` : null,
  ]
    .filter(Boolean)
    .join(', ')
    .concat('.');
}
