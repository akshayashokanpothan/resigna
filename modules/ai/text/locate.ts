/**
 * Finding the AI's quotes in the source. A model is asked to copy text
 * exactly, but may change whitespace or quote marks. We search a normalised
 * copy and map the match back, so what is saved is always the source's own
 * characters at their real position (the database checks it again).
 */

const CHAR_MAP: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '‚': "'",
  '‛': "'",
  '“': '"',
  '”': '"',
  '„': '"',
  '–': '-',
  '—': '-',
  '…': '...',
  ' ': ' ',
};

interface Normalised {
  text: string;
  /** For each UTF-16 index of `text`, the UTF-16 index in the original. */
  map: number[];
}

function normalise(original: string, foldCase: boolean): Normalised {
  let text = '';
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < original.length; i++) {
    const ch = original[i]!;
    if (/\s/.test(ch)) {
      if (!lastWasSpace && text.length > 0) {
        text += ' ';
        map.push(i);
      }
      lastWasSpace = true;
      continue;
    }
    lastWasSpace = false;
    let out = CHAR_MAP[ch] ?? ch;
    if (foldCase) out = out.toLowerCase();
    for (const c of out) {
      text += c;
      map.push(i);
    }
  }
  if (text.endsWith(' ')) {
    text = text.slice(0, -1);
    map.pop();
  }
  return { text, map };
}

/** Strips quote marks and ellipses a model may wrap around a quote. */
function trimQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/^(\.\.\.|…)\s*|\s*(\.\.\.|…)$/g, '')
    .trim();
}

/**
 * The UTF-16 range [start, end) of `quote` in `text`, or null. Tries an exact
 * match, then ignoring whitespace and quote-mark differences, then case.
 * Leading and trailing spaces are never part of the range.
 */
export function locateQuote(text: string, quote: string): { start: number; end: number } | null {
  const q = trimQuote(quote);
  if (q.length === 0) return null;
  const exact = text.indexOf(q);
  if (exact >= 0) return { start: exact, end: exact + q.length };
  for (const foldCase of [false, true]) {
    const hay = normalise(text, foldCase);
    const needle = normalise(q, foldCase).text;
    if (!needle) continue;
    const at = hay.text.indexOf(needle);
    if (at < 0) continue;
    const start = hay.map[at]!;
    const end = hay.map[at + needle.length - 1]! + 1;
    // A mapped character can be a surrogate pair's first half: include its partner.
    const code = text.charCodeAt(end - 1);
    const fullEnd = code >= 0xd800 && code <= 0xdbff ? end + 1 : end;
    return { start, end: fullEnd };
  }
  return null;
}
