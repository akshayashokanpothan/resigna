/**
 * Character offsets in Resigna count Unicode code points (see migration 0008),
 * so `substr()` in Postgres and the app agree. JavaScript strings index UTF-16
 * code units, which differ from code points after any emoji or other character
 * outside the Basic Multilingual Plane. These helpers convert between the two.
 */

/** A converter for one text, built once and reused for every offset in it. */
export interface OffsetMap {
  /** UTF-16 index → code point offset. */
  toCodePoint(utf16Index: number): number;
  /** Code point offset → UTF-16 index. */
  toUtf16(codePointOffset: number): number;
  /** Length of the text in code points. */
  readonly length: number;
}

export function createOffsetMap(text: string): OffsetMap {
  // Fast path: no surrogate pairs means both indexes are the same.
  if (!/[\uD800-\uDBFF]/.test(text)) {
    return {
      toCodePoint: (i) => i,
      toUtf16: (i) => i,
      length: text.length,
    };
  }
  const utf16ToCp = new Int32Array(text.length + 1);
  const cpToUtf16: number[] = [];
  let cp = 0;
  for (let i = 0; i < text.length; i++) {
    utf16ToCp[i] = cp;
    const code = text.charCodeAt(i);
    const isHigh = code >= 0xd800 && code <= 0xdbff;
    cpToUtf16.push(i);
    if (isHigh && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
        utf16ToCp[i] = cp;
      }
    }
    cp++;
  }
  utf16ToCp[text.length] = cp;
  cpToUtf16.push(text.length);
  return {
    toCodePoint: (i) => utf16ToCp[Math.max(0, Math.min(i, text.length))]!,
    toUtf16: (i) => cpToUtf16[Math.max(0, Math.min(i, cp))]!,
    length: cp,
  };
}

/** The text between two code point offsets. Matches Postgres substr(text, start + 1, end - start). */
export function sliceByCodePoints(text: string, start: number, end: number): string {
  const map = createOffsetMap(text);
  return text.slice(map.toUtf16(start), map.toUtf16(end));
}
