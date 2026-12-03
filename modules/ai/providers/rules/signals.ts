/**
 * The vocabulary Resigna Basic (the free, rule-based engine) reads research
 * with. Each signal is a kind of thing researchers keep as evidence, with the
 * words that usually mark it. Matching is on whole words, case-insensitive.
 */

export type SignalKind =
  'pain_point' | 'need' | 'behaviour' | 'workaround' | 'emotion' | 'expectation' | 'goal';

export interface Signal {
  kind: SignalKind;
  label: string;
  /** Why this matters to a researcher, in plain words; the matched phrase follows. */
  reason: string;
  /** Lower-case phrases; a trailing * matches any word ending. */
  phrases: string[];
  weight: number;
}

export const SIGNALS: Signal[] = [
  {
    kind: 'pain_point',
    reason: 'Something got in their way',
    label: 'a pain point',
    weight: 3,
    phrases: [
      'frustrat*',
      'annoy*',
      'confus*',
      'difficult*',
      'hard to',
      'struggl*',
      'stuck',
      'problem*',
      'issue',
      'issues',
      'broken',
      "doesn't work",
      "didn't work",
      "can't",
      "couldn't",
      'impossible',
      'waste*',
      'slow',
      'took forever',
      'too long',
      'painful',
      'hate*',
      'worst',
      'fail*',
      'error*',
      'lost',
      'gave up',
      'give up',
      'not sure',
      "wasn't sure",
      'unclear',
      'complicated',
      'messy',
      'a pain',
      'late',
      'overdue',
    ],
  },
  {
    kind: 'need',
    reason: 'They say what they want or need',
    label: 'a need',
    weight: 3,
    phrases: [
      'i need',
      'we need',
      'i want',
      'we want',
      'i wish',
      'wish there',
      'would like',
      "i'd like",
      'would have helped',
      'would help',
      'it would be',
      'should be able',
      'if only',
      'i hope',
      'would love',
      "i'd love",
      'it needs',
    ],
  },
  {
    kind: 'workaround',
    reason: 'They found their own way around a gap',
    label: 'a workaround',
    weight: 3,
    phrases: [
      'instead',
      'workaround',
      // Not "so i" or "again": they mark ordinary storytelling far more often
      // than a workaround (E2E issue #4).
      'ended up',
      'end up',
      'i just',
      'manually',
      'spreadsheet',
      'excel',
      'write it down',
      'wrote it down',
      'screenshot*',
      // Not bare "called": "a studio called Northlight" isn't a workaround.
      'i called',
      'we called',
      'called them',
      'called the',
      'called back',
      'call them',
      'double-check*',
      'double check*',
      'check again',
      'sticky note*',
      'reminder*',
    ],
  },
  {
    kind: 'behaviour',
    reason: 'Shows what they usually do',
    label: 'a behaviour',
    weight: 2,
    phrases: [
      'i usually',
      'i always',
      'i never',
      'every time',
      'each time',
      'every day',
      'every week',
      'i tend to',
      'normally',
      'typically',
      'most of the time',
      'i often',
      'first thing',
      'i start',
      'i check',
      'i use',
    ],
  },
  {
    kind: 'emotion',
    reason: 'Shows how they felt',
    label: 'a strong feeling',
    weight: 2,
    phrases: [
      'worried',
      'worry',
      'anxious',
      'stress*',
      'scared',
      'afraid',
      'nervous',
      'upset',
      'angry',
      'love*',
      'happy',
      'relieved',
      'excited',
      'embarrass*',
      'overwhelm*',
      'trust',
      "don't trust",
      'nightmare',
      'amazing',
      'awful',
      'terrible',
    ],
  },
  {
    kind: 'expectation',
    reason: 'Shows what they expected to happen',
    label: 'an expectation',
    weight: 2,
    phrases: [
      'i expected',
      'i thought',
      'i assumed',
      'supposed to',
      'should have',
      'i was expecting',
      'surprised',
      'expected it',
    ],
  },
  {
    kind: 'goal',
    reason: 'Says what they were trying to do',
    label: 'a goal',
    weight: 2,
    phrases: [
      'i was trying to',
      'i try to',
      'my goal',
      'the point is',
      'so that i',
      'in order to',
      'i just want',
    ],
  },
];

function phraseRegex(phrase: string): RegExp {
  const escaped = phrase
    .split('*')
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]"))
    .join('[\\p{L}]*');
  return new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, 'iu');
}

const COMPILED = SIGNALS.map((s) => ({
  ...s,
  regexes: s.phrases.map((p) => ({ p, re: phraseRegex(p) })),
}));

export interface SignalHit {
  kind: SignalKind;
  label: string;
  reason: string;
  phrase: string;
  weight: number;
}

/** Every signal found in a text, strongest first, one hit per kind. */
export function findSignals(text: string): SignalHit[] {
  const hits: SignalHit[] = [];
  for (const s of COMPILED) {
    const m = s.regexes.find(({ re }) => re.test(text));
    if (m) {
      const found = m.re.exec(text)![0];
      hits.push({
        kind: s.kind,
        label: s.label,
        reason: s.reason,
        phrase: found,
        weight: s.weight,
      });
    }
  }
  return hits.sort((a, b) => b.weight - a.weight);
}

const STOPWORDS = new Set(
  (
    'a about above every after again all also am an and any are as at be because been before being ' +
    'below between both but by can could did do does doing down during each few for from ' +
    'further had has have having he her here hers him his how i if in into is it its itself ' +
    'just me more most my myself no nor not now of off on once only or other our ours out over ' +
    'own same she should so some such than that the their theirs them then there these they ' +
    'this those through to too under until up very was we were what when where which while ' +
    'who whom why will with would you your yours yeah yes okay ok like really thing things ' +
    'know think mean kind sort got get going go went said say says lot bit maybe actually ' +
    'well um uh oh one two way time something anything everything nothing someone people ' +
    "don't didn't can't couldn't wasn't isn't it's i'm i've i'd that's there's they're " +
    'want need wish would like sure still even much many make made us let back ' +
    'honestly basically literally probably definitely totally usually always never often ' +
    'sometimes gets getting kinda gonna wanna happen happens happened feel feels felt ' +
    'come comes came take takes took looks seems seemed'
  ).split(' '),
);

/** Content words of a text: lower-case, no stopwords, at least 4 letters. */
export function keywords(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}][\p{L}'’-]+/gu) ?? [])
    .map((w) => w.replace(/['’]s$/, ''))
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
}

/**
 * Words that mark things going well. A quote with one of these and no pain
 * point pushes back on an insight that says people struggle.
 */
const POSITIVE = [
  'works well',
  'worked well',
  'works fine',
  'easy',
  'easier',
  'simple',
  'smooth*',
  'love*',
  'great',
  'no problem',
  'no problems',
  'never had a problem',
  'never had an issue',
  'never had any',
  'happy with',
  'fine for me',
  "doesn't bother me",
  'not a big deal',
  'not an issue',
  'straightforward',
  'quick',
  'convenient',
  'helpful',
].map((p) => ({ p, re: phraseRegex(p) }));

/** The first going-well phrase in a text, or null. */
export function findPositive(text: string): string | null {
  for (const { re } of POSITIVE) {
    const m = re.exec(text);
    if (m) return m[0];
  }
  return null;
}
