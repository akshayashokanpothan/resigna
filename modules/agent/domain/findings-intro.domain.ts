import { findPatternPii } from '@/modules/ai/text/pii-patterns';

/**
 * Rules an introduction must pass before it goes on a findings page. An engine may only sum up
 * the insights a person accepted, so anything it could have added is refused: numbers, claims
 * about everyone, quotations, personal details. Refused text is never shown; the plain
 * introduction is used instead.
 */

const NUMBER_WORDS: Record<string, string> = {
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  half: 'half',
  dozen: 'dozen',
  dozens: 'dozens',
  hundreds: 'hundreds',
  twice: 'twice',
};
/** Words that claim more people, or more certainty, than a finding may have. */
const SWEEPING =
  /(?<![\p{L}-])(all|always|everybody|everyone|every|majority|most|never|nobody|none|no one|only|proves?|proven)(?![\p{L}-])/giu;

function numbersIn(text: string): Set<string> {
  const found = new Set(text.match(/\d+(?:[.,]\d+)*/g) ?? []);
  for (const w of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (Object.hasOwn(NUMBER_WORDS, w)) found.add(NUMBER_WORDS[w]!);
  }
  return found;
}

const sweepingIn = (text: string): Set<string> =>
  new Set((text.match(SWEEPING) ?? []).map((w) => w.toLowerCase()));

export const INTRO_MAX = 700;

/** Why an introduction can't be used, for the log; null when it is fine. */
export function introProblem(
  intro: string,
  basis: { study: string; statements: string[] },
): string | null {
  const text = intro.trim();
  if (text.length < 40) return 'it was too short';
  if (text.length > INTRO_MAX) return 'it was too long';
  if (/["“”„«»]|(?<!\p{L})['‘]/u.test(text)) return 'it quoted someone';
  if (/^\s*(#|[-*•]\s|\d+[.)]\s)|\*\*|\n\s*\n/m.test(text)) return 'it was not plain text';
  if (findPatternPii(text).length > 0) return 'it held personal details';
  const allowed = [basis.study, ...basis.statements].join('\n');
  const known = numbersIn(allowed);
  if ([...numbersIn(text)].some((n) => !known.has(n))) return 'it gave a number no finding has';
  const words = sweepingIn(allowed);
  if ([...sweepingIn(text)].some((w) => !words.has(w))) return 'it said more than the findings';
  return null;
}
